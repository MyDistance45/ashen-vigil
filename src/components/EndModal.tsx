import React from 'react';
import { DifficultyMode, EncounterMode, RunStats } from '../game/types';
import { WEAPONS } from '../game/weapons';

interface EndModalProps {
  outcome: 'VICTORY' | 'DEFEAT';
  stats: RunStats;
  bossName: string;
  bossRemainingHp: number;
  bossMaxHp: number;
  maxFlasks: number;
  onRetryBoss: (difficulty?: DifficultyMode) => void;
  onSwitchEncounter: (encounter: EncounterMode) => void;
  onGoTraining: () => void;
  onReturnTitle: () => void;
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export const EndModal: React.FC<EndModalProps> = ({
  outcome,
  stats,
  bossName,
  bossRemainingHp,
  bossMaxHp,
  maxFlasks,
  onRetryBoss,
  onSwitchEncounter,
  onGoTraining,
  onReturnTitle,
}) => {
  const isVictory = outcome === 'VICTORY';
  const isNightmare = stats.difficulty === 'NIGHTMARE';
  const isGauntlet = stats.encounter === 'GAUNTLET';
  const weapon = WEAPONS[stats.weaponId];

  const headline = isVictory
    ? isGauntlet
      ? 'GAUNTLET CONQUERED'
      : isNightmare
      ? 'NIGHTMARE CONQUERED'
      : 'FOE FELLED'
    : 'YOU DIED';

  const subcopy = isVictory
    ? isGauntlet
      ? 'Both Malakor and Sunless have fallen in a single unbroken vigil.'
      : isNightmare
      ? `${bossName} yields in true Phase II fury.`
      : `${bossName} falls to disciplined spacing and timing.`
    : `${bossName} endured with ${bossRemainingHp} / ${bossMaxHp} HP remaining.`;

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#090a0e]/88 p-6">
      <div className="w-full max-w-lg bg-[#11131b] border border-[#32384a] p-7 text-center">
        <div
          className={`font-display text-3xl md:text-4xl font-semibold tracking-[0.16em] mb-2 ${
            isVictory ? 'text-[#f5c451]' : 'text-[#c9383e]'
          }`}
        >
          {headline}
        </div>
        <p className="text-sm text-[#a7a196] mb-5">{subcopy}</p>

        {/* Clean Tabular Breakdown */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-left p-4 bg-[#0b0d13] border border-[#232735] mb-5">
          <div>
            <div className="text-[11px] text-[#8d877c]">Armament</div>
            <div className="text-xs font-medium text-[#efe9dc] truncate">{weapon.name}</div>
          </div>
          <div>
            <div className="text-[11px] text-[#8d877c]">Vigil</div>
            <div className={`text-xs font-medium ${isNightmare ? 'text-[#ff7c43]' : 'text-[#efe9dc]'}`}>
              {isNightmare ? 'Nightmare' : 'Standard'}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#8d877c]">Duration</div>
            <div className="text-xs font-mono-num text-[#efe9dc]">
              {formatDuration(stats.elapsedSeconds)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#8d877c]">Damage Dealt</div>
            <div className="text-xs font-mono-num text-[#efe9dc]">{stats.damageDealt}</div>
          </div>
          <div>
            <div className="text-[11px] text-[#8d877c]">Perfect Dodges</div>
            <div className="text-xs font-mono-num text-[#efe9dc]">{stats.perfectDodges}</div>
          </div>
          <div>
            <div className="text-[11px] text-[#8d877c]">Flasks Used</div>
            <div className="text-xs font-mono-num text-[#efe9dc]">
              {stats.flasksUsed} / {maxFlasks}
            </div>
          </div>
        </div>

        {/* Primary Retry & Difficulty Toggle */}
        <div className="flex flex-wrap items-center justify-center gap-2.5 mb-3">
          <button
            type="button"
            onClick={() => onRetryBoss()}
            className="px-5 py-2.5 text-sm font-semibold bg-[#d99b38] text-[#090a0e] hover:bg-[#e8ad4a] transition-colors cursor-pointer whitespace-nowrap"
          >
            {isVictory ? 'Fight Again' : 'Challenge Again'}
          </button>
          {!isNightmare && (
            <button
              type="button"
              onClick={() => onRetryBoss('NIGHTMARE')}
              className="px-4 py-2.5 text-sm font-semibold bg-[#291317] text-[#ffd5c8] border border-[#e24a3b] hover:bg-[#3a191f] transition-colors cursor-pointer whitespace-nowrap"
            >
              Try Nightmare (+1 Flask)
            </button>
          )}
        </div>

        {/* Direct One-Click Boss Repick Row */}
        <div className="pt-3 border-t border-[#232735] flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => onSwitchEncounter('MALAKOR')}
            className="px-3 py-1.5 text-xs bg-[#181c26] text-[#efe9dc] border border-[#2f3647] hover:border-[#d99b38] cursor-pointer whitespace-nowrap"
          >
            Fight Malakor
          </button>
          <button
            type="button"
            onClick={() => onSwitchEncounter('SUNLESS')}
            className="px-3 py-1.5 text-xs bg-[#181526] text-[#d6b8ff] border border-[#3a2d54] hover:border-[#b37aff] cursor-pointer whitespace-nowrap"
          >
            Fight Sunless
          </button>
          <button
            type="button"
            onClick={() => onSwitchEncounter('GAUNTLET')}
            className="px-3 py-1.5 text-xs bg-[#181c26] text-[#f5c451] border border-[#2f3647] hover:border-[#d99b38] cursor-pointer whitespace-nowrap"
          >
            Two-Boss Gauntlet
          </button>
          <button
            type="button"
            onClick={onGoTraining}
            className="px-3 py-1.5 text-xs text-[#b8b2a6] border border-[#252a38] hover:text-[#efe9dc] cursor-pointer whitespace-nowrap"
          >
            Training
          </button>
          <button
            type="button"
            onClick={onReturnTitle}
            className="px-3 py-1.5 text-xs text-[#b8b2a6] border border-[#252a38] hover:text-[#efe9dc] cursor-pointer whitespace-nowrap"
          >
            Switch Weapon
          </button>
        </div>
      </div>
    </div>
  );
};

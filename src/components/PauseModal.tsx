import React from 'react';
import { DifficultyMode, EncounterMode } from '../game/types';

interface PauseModalProps {
  encounter: EncounterMode;
  difficulty: DifficultyMode;
  onResume: () => void;
  onRestart: () => void;
  onSwitchEncounter: (enc: EncounterMode) => void;
  onReturnTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  encounter,
  difficulty,
  onResume,
  onRestart,
  onSwitchEncounter,
  onReturnTitle,
}) => {
  const titleMap: Record<EncounterMode, string> = {
    TUTORIAL: 'The Ash Courtyard',
    MALAKOR: 'Malakor, Knight of the Dying Sun',
    SUNLESS: 'Sunless, Hound of the Abyss',
    GAUNTLET: 'Two-Boss Gauntlet (Malakor -> Sunless)',
  };

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#090a0e]/85 p-6">
      <div className="w-full max-w-md bg-[#11131b] border border-[#2e3444] p-7 text-center">
        <h2 className="font-display text-2xl font-semibold tracking-[0.14em] text-[#efe9dc] mb-2">
          VIGIL PAUSED
        </h2>
        <p className="text-xs text-[#9c9688] mb-5">
          {titleMap[encounter]} · {difficulty === 'NIGHTMARE' ? 'Nightmare' : 'Standard'}
        </p>

        <div className="flex flex-col gap-2 mb-4">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-2.5 px-4 text-sm font-semibold bg-[#d99b38] text-[#090a0e] hover:bg-[#e8ad4a] transition-colors cursor-pointer"
          >
            Resume
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="w-full py-2.5 px-4 text-sm font-medium bg-[#181c26] text-[#efe9dc] border border-[#32394b] hover:border-[#d99b38] transition-colors cursor-pointer"
          >
            Restart Encounter
          </button>
        </div>

        {/* Direct Boss Repick inside Pause as well */}
        <div className="grid grid-cols-3 gap-1.5 mb-4">
          <button
            type="button"
            onClick={() => onSwitchEncounter('MALAKOR')}
            className="py-2 px-2 text-xs bg-[#161923] text-[#d6d0c4] border border-[#2b3142] hover:border-[#d99b38] cursor-pointer"
          >
            Malakor
          </button>
          <button
            type="button"
            onClick={() => onSwitchEncounter('SUNLESS')}
            className="py-2 px-2 text-xs bg-[#161923] text-[#d6b8ff] border border-[#2b3142] hover:border-[#b37aff] cursor-pointer"
          >
            Sunless
          </button>
          <button
            type="button"
            onClick={() => onSwitchEncounter('GAUNTLET')}
            className="py-2 px-2 text-xs bg-[#161923] text-[#f5c451] border border-[#2b3142] hover:border-[#d99b38] cursor-pointer"
          >
            Gauntlet
          </button>
        </div>

        <button
          type="button"
          onClick={onReturnTitle}
          className="w-full py-2 px-4 text-xs font-medium text-[#b8b2a6] border border-[#252a38] hover:text-[#efe9dc] hover:border-[#495169] transition-colors cursor-pointer mb-5"
        >
          Return to Title & Armory
        </button>

        <div className="pt-4 border-t border-[#232735] text-[11px] text-[#8d877c] leading-relaxed font-mono-num">
          A / D Move · Space / Shift Roll · J / Click Light · K / Right-Click Heavy · R Flask
        </div>
      </div>
    </div>
  );
};

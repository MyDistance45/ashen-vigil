import React from 'react';
import { DifficultyMode, EncounterMode, WeaponId } from '../game/types';
import { WEAPON_LIST } from '../game/weapons';

interface TitleScreenProps {
  selectedWeapon: WeaponId;
  selectedEncounter: EncounterMode;
  selectedDifficulty: DifficultyMode;
  onSelectWeapon: (id: WeaponId) => void;
  onSelectEncounter: (enc: EncounterMode) => void;
  onSelectDifficulty: (diff: DifficultyMode) => void;
  onStart: (mode: EncounterMode) => void;
  muted: boolean;
  onToggleMute: () => void;
}

function RatingBars({ value }: { value: number }) {
  return (
    <div className="flex items-center gap-1" aria-label={`${value} out of 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span
          key={n}
          className={`h-1.5 w-3.5 transition-colors ${
            n <= value ? 'bg-[#d99b38]' : 'bg-[#252a36]'
          }`}
        />
      ))}
    </div>
  );
}

function WeaponIcon({ id }: { id: WeaponId }) {
  if (id === 'daggers') {
    return (
      <svg viewBox="0 0 28 28" className="w-5 h-5 text-[#d99b38]" fill="none" stroke="currentColor" strokeWidth="1.75">
        <path d="M7 21L16 12M16 12L19 6L13 9L16 12ZM11 17L13 19" strokeLinecap="square" />
        <path d="M12 22L21 13M21 13L24 7L18 10L21 13ZM16 18L18 20" strokeLinecap="square" opacity="0.65" />
      </svg>
    );
  }
  if (id === 'longsword') {
    return (
      <svg viewBox="0 0 28 28" className="w-5 h-5 text-[#d99b38]" fill="none" stroke="currentColor" strokeWidth="1.75">
        <path d="M6 22L22 6M22 6L22 10M22 6L18 6M9 15L13 19" strokeLinecap="square" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 28 28" className="w-5 h-5 text-[#d99b38]" fill="none" stroke="currentColor" strokeWidth="1.75">
      <path d="M4 24L21 7M21 7L24 4L18 6L21 7ZM16 9L19 12" strokeLinecap="square" />
    </svg>
  );
}

const ENCOUNTERS: Array<{
  id: Exclude<EncounterMode, 'TUTORIAL'>;
  title: string;
  tag: string;
  desc: string;
}> = [
  {
    id: 'MALAKOR',
    title: 'Malakor',
    tag: 'Armored Knight',
    desc: 'Heavy greatsword sweeps, lunging thrusts, and Phase II cinder slams.',
  },
  {
    id: 'SUNLESS',
    title: 'Sunless',
    tag: 'Abyssal Wolf Beast',
    desc: 'Agile pounces, claw combos, snapping lunges, and Phase II abyssal howls.',
  },
  {
    id: 'GAUNTLET',
    title: 'Two-Boss Gauntlet',
    tag: 'Back-to-Back',
    desc: 'Face Malakor then Sunless consecutively (+1 Flask restored between bosses).',
  },
];

export const TitleScreen: React.FC<TitleScreenProps> = ({
  selectedWeapon,
  selectedEncounter,
  selectedDifficulty,
  onSelectWeapon,
  onSelectEncounter,
  onSelectDifficulty,
  onStart,
  muted,
  onToggleMute,
}) => {
  const activeEncounter = selectedEncounter === 'TUTORIAL' ? 'MALAKOR' : selectedEncounter;

  const startLabel =
    activeEncounter === 'SUNLESS'
      ? 'Challenge Sunless'
      : activeEncounter === 'GAUNTLET'
      ? 'Start Two-Boss Gauntlet'
      : 'Challenge Malakor';

  return (
    <div className="absolute inset-0 z-20 flex flex-col justify-between p-4 md:p-7 bg-gradient-to-b from-[#090a0e]/85 via-[#090a0e]/45 to-[#090a0e]/94 overflow-y-auto">
      {/* Top row */}
      <div className="flex items-center justify-between shrink-0">
        <span className="text-xs tracking-[0.18em] text-[#9c9688] uppercase">
          Sanctuary of the Dying Sun
        </span>
        <button
          type="button"
          onClick={onToggleMute}
          className="px-3 py-1.5 text-xs font-medium text-[#c9c3b8] border border-[#2b303f] bg-[#101218]/90 hover:border-[#d99b38]/60 hover:text-[#f2ede4] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {muted ? 'Audio: Off' : 'Audio: On'}
        </button>
      </div>

      {/* Center focal lockup & Armory + Boss Selectors */}
      <div className="mx-auto w-full max-w-4xl flex flex-col items-center text-center my-auto py-2">
        <div className="mb-3 flex flex-col items-center">
          <svg
            viewBox="0 0 420 66"
            className="w-[260px] sm:w-[350px] h-auto mb-1"
            aria-label="Ashen Vigil"
          >
            <g stroke="#d99b38" strokeWidth="1.2" opacity="0.7">
              <line x1="20" y1="32" x2="115" y2="32" />
              <line x1="305" y1="32" x2="400" y2="32" />
              <polygon points="210,3 218,13 210,23 202,13" fill="none" />
              <line x1="210" y1="1" x2="210" y2="25" />
            </g>
            <text
              x="210"
              y="50"
              textAnchor="middle"
              fill="#efe9dc"
              fontFamily="'Cinzel', Georgia, serif"
              fontSize="32"
              fontWeight="600"
              letterSpacing="6"
            >
              ASHEN VIGIL
            </text>
          </svg>
          <p className="max-w-lg text-xs text-[#b8b2a6] leading-relaxed">
            Pure spacing, stamina discipline, and deliberate steel. Choose your armament, boss encounter, and difficulty.
          </p>
        </div>

        {/* 3-Weapon Armory Selector */}
        <div className="w-full grid grid-cols-1 md:grid-cols-3 gap-2.5 mb-3 text-left">
          {WEAPON_LIST.map((w) => {
            const active = selectedWeapon === w.id;
            return (
              <button
                key={w.id}
                type="button"
                onClick={() => onSelectWeapon(w.id)}
                className={`p-3 border transition-colors cursor-pointer flex flex-col justify-between ${
                  active
                    ? 'bg-[#171a24]/95 border-[#d99b38]'
                    : 'bg-[#10121a]/88 border-[#262b38] hover:border-[#4b536b]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <WeaponIcon id={w.id} />
                    {active && (
                      <span className="text-[11px] font-medium tracking-wider text-[#d99b38] uppercase">
                        Equipped
                      </span>
                    )}
                  </div>
                  <h2 className="font-display text-sm font-semibold text-[#f2ede4] tracking-wide">
                    {w.name}
                  </h2>
                  <div className="text-[11px] text-[#9c9688] mb-1.5">{w.archetype}</div>
                  <p className="text-[11px] text-[#c2bcb0] leading-relaxed mb-2.5">
                    {w.summary}
                  </p>
                </div>

                <div className="pt-2 border-t border-[#242936] grid grid-cols-2 gap-x-3 gap-y-1 text-[10px] text-[#9c9688]">
                  <div className="flex items-center justify-between gap-1.5">
                    <span>Range</span>
                    <RatingBars value={w.ratings.range} />
                  </div>
                  <div className="flex items-center justify-between gap-1.5">
                    <span>Speed</span>
                    <RatingBars value={w.ratings.speed} />
                  </div>
                  <div className="flex items-center justify-between gap-1.5">
                    <span>Mobility</span>
                    <RatingBars value={w.ratings.mobility} />
                  </div>
                  <div className="flex items-center justify-between gap-1.5">
                    <span>Stance</span>
                    <RatingBars value={w.ratings.impact} />
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Boss / Gauntlet Selector (No prerequisite — pick Malakor, Sunless, or Gauntlet) */}
        <div className="w-full grid grid-cols-1 md:grid-cols-3 gap-2.5 mb-3 text-left">
          {ENCOUNTERS.map((enc) => {
            const active = activeEncounter === enc.id;
            const isSunless = enc.id === 'SUNLESS';
            return (
              <button
                key={enc.id}
                type="button"
                onClick={() => onSelectEncounter(enc.id)}
                className={`p-3 border transition-colors cursor-pointer ${
                  active
                    ? isSunless
                      ? 'bg-[#1a1426]/95 border-[#b37aff]'
                      : 'bg-[#171a24]/95 border-[#d99b38]'
                    : 'bg-[#10121a]/88 border-[#262b38] hover:border-[#4b536b]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-0.5">
                  <span className="font-display text-sm font-semibold text-[#efe9dc]">
                    {enc.title}
                  </span>
                  <span
                    className={`text-[10px] uppercase tracking-wider ${
                      active
                        ? isSunless
                          ? 'text-[#c99eff]'
                          : 'text-[#d99b38]'
                        : 'text-[#8d877c]'
                    }`}
                  >
                    {enc.tag}
                  </span>
                </div>
                <p className="text-[11px] text-[#b4aea2] leading-snug">{enc.desc}</p>
              </button>
            );
          })}
        </div>

        {/* Difficulty Segmented Selector (Standard vs Nightmare) */}
        <div className="w-full max-w-2xl grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-4 text-left">
          <button
            type="button"
            onClick={() => onSelectDifficulty('STANDARD')}
            className={`px-3.5 py-2.5 border transition-colors cursor-pointer ${
              selectedDifficulty === 'STANDARD'
                ? 'bg-[#171a24]/95 border-[#d99b38]'
                : 'bg-[#10121a]/88 border-[#262b38] hover:border-[#4b536b]'
            }`}
          >
            <div className="flex items-center justify-between gap-2 mb-0.5">
              <span className="font-display text-sm font-semibold text-[#efe9dc]">
                Standard Vigil
              </span>
              <span className="text-[11px] font-mono-num text-[#d99b38]">3 Flasks</span>
            </div>
            <div className="text-[11px] text-[#a7a196]">
              Two-phase encounter starting in Phase I.
            </div>
          </button>

          <button
            type="button"
            onClick={() => onSelectDifficulty('NIGHTMARE')}
            className={`px-3.5 py-2.5 border transition-colors cursor-pointer ${
              selectedDifficulty === 'NIGHTMARE'
                ? 'bg-[#221216]/95 border-[#e24a3b]'
                : 'bg-[#10121a]/88 border-[#262b38] hover:border-[#6e3232]'
            }`}
          >
            <div className="flex items-center justify-between gap-2 mb-0.5">
              <span className="font-display text-sm font-semibold text-[#f5b4a4]">
                Nightmare Mode
              </span>
              <span className="text-[11px] font-mono-num text-[#ff7c43]">+1 Flask (4 Total)</span>
            </div>
            <div className="text-[11px] text-[#c2a8a3]">
              Starts immediately in Phase II at 100% HP with exclusive attacks.
            </div>
          </button>
        </div>

        {/* Primary Actions */}
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => onStart('TUTORIAL')}
            className="px-5 py-2.5 text-sm font-semibold tracking-wide bg-[#d99b38] text-[#090a0e] hover:bg-[#e8ad4a] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Enter Training Grounds
          </button>
          <button
            type="button"
            onClick={() => onStart(activeEncounter)}
            className={`px-5 py-2.5 text-sm font-semibold tracking-wide border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedDifficulty === 'NIGHTMARE'
                ? 'bg-[#291317]/95 text-[#ffd5c8] border-[#e24a3b] hover:bg-[#3a191f]'
                : 'bg-[#181c26]/95 text-[#efe9dc] border-[#3a4154] hover:border-[#d99b38]'
            }`}
          >
            {selectedDifficulty === 'NIGHTMARE' ? `Nightmare: ${startLabel}` : startLabel}
          </button>
        </div>
      </div>

      {/* Flat Single-Line Control Hint */}
      <div className="text-center text-xs text-[#9c9688] tracking-wide font-mono-num shrink-0">
        A / D Move · Space / Shift Roll · J / Click Light · K / Right-Click Heavy · R Crimson Flask · Esc Pause
      </div>
    </div>
  );
};

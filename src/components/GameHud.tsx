import React from 'react';
import { Volume2, VolumeX, Pause } from 'lucide-react';
import { EncounterMode, HudSnapshot, WeaponId } from '../game/types';
import { WEAPON_LIST, WEAPONS } from '../game/weapons';

interface GameHudProps {
  hud: HudSnapshot;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onSwitchWeapon: (id: WeaponId) => void;
  onSwitchBoss: (encounter: EncounterMode) => void;
  onEnterBoss: () => void;
}

const BOSS_SWITCH_OPTIONS: Array<{ id: Exclude<EncounterMode, 'TUTORIAL'>; label: string }> = [
  { id: 'MALAKOR', label: 'Malakor' },
  { id: 'SUNLESS', label: 'Sunless' },
  { id: 'GAUNTLET', label: 'Gauntlet' },
];

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  muted,
  onToggleMute,
  onPause,
  onSwitchWeapon,
  onSwitchBoss,
  onEnterBoss,
}) => {
  const hpPct = Math.max(0, Math.min(100, (hud.playerHp / hud.playerMaxHp) * 100));
  const trailHpPct = Math.max(hpPct, Math.min(100, (hud.playerTrailHp / hud.playerMaxHp) * 100));
  const stamPct = Math.max(0, Math.min(100, (hud.playerStamina / hud.playerMaxStamina) * 100));

  const bossHpPct = Math.max(0, Math.min(100, (hud.bossHp / hud.bossMaxHp) * 100));
  const bossTrailPct = Math.max(bossHpPct, Math.min(100, (hud.bossTrailHp / hud.bossMaxHp) * 100));

  const activeWeapon = WEAPONS[hud.weaponId];

  const getTutorialInstruction = () => {
    const t = hud.tutorial;
    switch (t.step) {
      case 'ATTACKS': {
        const lightDone = t.lightLanded ? 'Done' : 'J / Click';
        const heavyDone = t.heavyLanded ? 'Done' : 'K / Right-Click';
        const breakDone = t.stanceBroken ? 'Done' : 'Heavy x2 to Stagger';
        return {
          title: 'Trial I · Light, Heavy & Stance Break',
          body: `Light (${lightDone}) · Heavy (${heavyDone}) · Break Stance (${breakDone})`,
        };
      }
      case 'DODGE':
        return {
          title: 'Trial II · Dodge Roll i-Frames',
          body: 'Watch the Automaton windup, then press Space / Shift to roll cleanly through the swing.',
        };
      case 'WEAPONS':
        return {
          title: 'Trial III · Spacing & Armaments',
          body: `Press 1, 2, or 3 (or click below) to test at least 2 weapons (${t.weaponsTried.length}/2 tried).`,
        };
      case 'FOG_GATE':
        return {
          title: 'Trial IV · Crimson Flask & Fog Gate',
          body: 'Press R to test your Flask, then walk into the shimmering Fog Gate on the right (or press E).',
        };
    }
  };

  const tutInfo = hud.encounter === 'TUTORIAL' ? getTutorialInstruction() : null;

  return (
    <div className="absolute inset-0 z-10 pointer-events-none flex flex-col justify-between p-4 md:p-6">
      {/* Top Row */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left Vitals Cluster */}
        <div className="flex flex-col gap-1.5 w-56 sm:w-72">
          <div className="flex items-center justify-between text-[11px] font-mono-num text-[#d8d2c7]">
            <span className="tracking-wider uppercase text-[#c4bdb0]">Vigor</span>
            <span>
              {hud.playerHp} / {hud.playerMaxHp}
            </span>
          </div>
          <div className="relative h-2.5 w-full bg-[#12141b] border border-[#2f3545]">
            <div
              className="absolute inset-y-0 left-0 bg-[#d99b38]"
              style={{ width: `${trailHpPct}%` }}
            />
            <div
              className="absolute inset-y-0 left-0 bg-[#b8292f]"
              style={{ width: `${hpPct}%` }}
            />
          </div>

          <div className="relative h-2 w-full bg-[#12141b] border border-[#2a303e]">
            <div
              className={`absolute inset-y-0 left-0 transition-colors ${
                hud.playerExhausted ? 'bg-[#8f4c38]' : 'bg-[#3b8c52]'
              }`}
              style={{ width: `${stamPct}%` }}
            />
          </div>

          <div className="flex items-center justify-between pt-1">
            <div className="flex items-center gap-1.5">
              {Array.from({ length: hud.maxFlasks }).map((_, idx) => {
                const filled = idx < hud.flasks;
                return (
                  <span
                    key={idx}
                    className={`inline-flex items-center justify-center w-5 h-5 border text-[10px] font-mono-num ${
                      filled
                        ? 'bg-[#3b2810] border-[#d99b38] text-[#f5c451]'
                        : 'bg-[#12141b] border-[#262b38] text-[#535a6e]'
                    }`}
                    title="Crimson Flask [R]"
                  >
                    +
                  </span>
                );
              })}
              <span className="text-[11px] text-[#9c9688] font-mono-num ml-1">
                [R] {hud.flasks}/{hud.maxFlasks}
              </span>
            </div>

            <span className="text-[11px] text-[#c9c3b8] font-medium truncate">
              {activeWeapon.name}
            </span>
          </div>
        </div>

        {/* Top-Center Tutorial Objective */}
        {tutInfo && (
          <div className="hidden md:flex flex-col items-center text-center max-w-lg px-4 py-2 bg-[#10121a]/90 border border-[#2d3344] pointer-events-auto">
            <div className="text-xs font-semibold text-[#f5c451] tracking-wide mb-0.5">
              {tutInfo.title}
            </div>
            <div className="text-xs text-[#d6d0c4] mb-2">{tutInfo.body}</div>
            <div className="flex items-center gap-1.5">
              {WEAPON_LIST.map((w, idx) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => onSwitchWeapon(w.id)}
                  className={`px-2 py-1 text-[11px] border transition-colors cursor-pointer whitespace-nowrap ${
                    hud.weaponId === w.id
                      ? 'bg-[#d99b38]/20 border-[#d99b38] text-[#f5c451]'
                      : 'bg-[#151822] border-[#2b3142] text-[#a7a196] hover:text-[#f2ede4]'
                  }`}
                >
                  [{idx + 1}] {w.name.split(' ')[1]}
                </button>
              ))}
              <button
                type="button"
                onClick={onEnterBoss}
                className="ml-2 px-2.5 py-1 text-[11px] font-semibold bg-[#d99b38] text-[#090a0e] hover:bg-[#e8ad4a] transition-colors cursor-pointer whitespace-nowrap"
              >
                Enter Arena
              </button>
            </div>
          </div>
        )}

        {/* Top-Right Direct Boss Switcher + Audio + Pause (no pause-menu trip required!) */}
        <div className="flex items-center gap-2 pointer-events-auto shrink-0">
          <div className="hidden sm:flex items-center bg-[#10121a]/90 border border-[#2b303f] p-0.5">
            {BOSS_SWITCH_OPTIONS.map((opt) => {
              const active = hud.encounter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSwitchBoss(opt.id)}
                  className={`px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? opt.id === 'SUNLESS'
                        ? 'bg-[#2a1d3d] text-[#d6b8ff]'
                        : 'bg-[#282118] text-[#f5c451]'
                      : 'text-[#9c9688] hover:text-[#efe9dc]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="w-9 h-9 flex items-center justify-center bg-[#10121a]/90 border border-[#2b303f] text-[#c9c3b8] hover:border-[#d99b38]/60 hover:text-[#f2ede4] transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onPause}
            aria-label="Pause game"
            className="w-9 h-9 flex items-center justify-center bg-[#10121a]/90 border border-[#2b303f] text-[#c9c3b8] hover:border-[#d99b38]/60 hover:text-[#f2ede4] transition-colors cursor-pointer"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Transient Callout Banner */}
      {hud.calloutBanner && (
        <div className="mx-auto my-auto text-center px-6 py-2">
          <div className="font-display text-lg md:text-2xl font-semibold tracking-[0.16em] text-[#efe9dc] drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
            {hud.calloutBanner}
          </div>
        </div>
      )}

      {/* Bottom Area */}
      <div className="flex flex-col items-center w-full">
        {hud.encounter === 'TUTORIAL' && tutInfo && (
          <div className="md:hidden mb-2 w-full max-w-md px-3 py-2 bg-[#10121a]/92 border border-[#2d3344] pointer-events-auto text-center">
            <div className="text-xs font-semibold text-[#f5c451]">{tutInfo.title}</div>
            <div className="text-[11px] text-[#d6d0c4] mt-0.5 mb-1.5">{tutInfo.body}</div>
            <div className="flex items-center justify-center gap-1.5 flex-wrap">
              {WEAPON_LIST.map((w, idx) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => onSwitchWeapon(w.id)}
                  className={`px-2 py-0.5 text-[11px] border cursor-pointer ${
                    hud.weaponId === w.id
                      ? 'bg-[#d99b38]/20 border-[#d99b38] text-[#f5c451]'
                      : 'bg-[#151822] border-[#2b3142] text-[#a7a196]'
                  }`}
                >
                  [{idx + 1}] {w.name.split(' ')[1]}
                </button>
              ))}
              <button
                type="button"
                onClick={onEnterBoss}
                className="px-2 py-0.5 text-[11px] font-semibold bg-[#d99b38] text-[#090a0e] cursor-pointer"
              >
                Arena
              </button>
            </div>
          </div>
        )}

        {hud.encounter === 'TUTORIAL' && hud.tutorial.atFogGate && (
          <div className="mb-3 px-4 py-1.5 bg-[#10121a]/95 border border-[#d99b38] text-xs text-[#f5c451] pointer-events-auto">
            Press <span className="font-mono-num font-semibold">E</span> or click{' '}
            <button
              type="button"
              onClick={onEnterBoss}
              className="underline font-semibold cursor-pointer ml-1"
            >
              Enter Fog Gate
            </button>
          </div>
        )}

        {hud.bossActive && (
          <div className="w-full max-w-2xl">
            <div className="flex items-baseline justify-between mb-1 px-0.5">
              <div className="flex items-baseline gap-2.5">
                <span className="font-display text-sm md:text-base font-semibold tracking-wider text-[#efe9dc]">
                  {hud.bossName}, {hud.bossSubtitle}
                </span>
                {hud.encounter === 'GAUNTLET' && (
                  <span className="text-[11px] font-mono-num text-[#d99b38]">
                    Gauntlet {hud.gauntletStage}/2
                  </span>
                )}
                {hud.difficulty === 'NIGHTMARE' ? (
                  <span className="text-[11px] font-medium tracking-wider text-[#ff5733] uppercase">
                    Nightmare · Phase II
                  </span>
                ) : (
                  hud.bossPhase === 2 && (
                    <span
                      className={`text-[11px] font-medium tracking-wider uppercase ${
                        hud.bossId === 'sunless' ? 'text-[#c98aff]' : 'text-[#ff7c43]'
                      }`}
                    >
                      Phase II
                    </span>
                  )
                )}
              </div>
              <div className="flex items-baseline gap-3 font-mono-num text-xs">
                {hud.lastBossDamageTimer > 0 && hud.lastBossDamage > 0 && (
                  <span className="text-[#f5c451] font-semibold">
                    {hud.lastBossDamage}
                  </span>
                )}
                <span className="text-[#a7a196]">
                  {hud.bossHp} / {hud.bossMaxHp}
                </span>
              </div>
            </div>

            <div className="relative h-3 w-full bg-[#101218] border border-[#3a3f50]">
              <div
                className="absolute inset-y-0 left-0 bg-[#f5c451]"
                style={{ width: `${bossTrailPct}%` }}
              />
              <div
                className={`absolute inset-y-0 left-0 ${
                  hud.bossId === 'sunless'
                    ? hud.bossPhase === 2
                      ? 'bg-[#8f44d9]'
                      : 'bg-[#6837a6]'
                    : hud.difficulty === 'NIGHTMARE'
                    ? 'bg-[#e2412c]'
                    : hud.bossPhase === 2
                    ? 'bg-[#d4442f]'
                    : 'bg-[#a8242a]'
                }`}
                style={{ width: `${bossHpPct}%` }}
              />
            </div>

            {hud.bossStaggered && (
              <div className="text-center mt-1.5 text-xs font-semibold tracking-widest text-[#f5c451] uppercase">
                Stance Broken — Land a Heavy Attack [K / Right-Click] for Critical Riposte
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

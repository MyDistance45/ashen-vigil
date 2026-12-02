import { useCallback, useEffect, useRef, useState } from 'react';
import { EndModal } from './components/EndModal';
import { GameHud } from './components/GameHud';
import { PauseModal } from './components/PauseModal';
import { TitleScreen } from './components/TitleScreen';
import { soundEngine } from './game/audio';
import { GameEngine } from './game/engine';
import { DifficultyMode, EncounterMode, HudSnapshot, WeaponId } from './game/types';

const BACKDROP_STANDARD = '/src/assets/images/arena_moonlit_cathedral_1796007654944.jpg';
const BACKDROP_ECLIPSE = '/src/assets/images/arena_eclipse_sanctum_1796007655391.jpg';

const INITIAL_HUD: HudSnapshot = {
  screen: 'TITLE',
  encounter: 'MALAKOR',
  difficulty: 'STANDARD',
  gauntletStage: 1,
  playerHp: 100,
  playerMaxHp: 100,
  playerTrailHp: 100,
  playerStamina: 100,
  playerMaxStamina: 100,
  playerExhausted: false,
  flasks: 3,
  maxFlasks: 3,
  weaponId: 'longsword',
  bossActive: false,
  bossId: 'malakor',
  bossName: 'Malakor',
  bossSubtitle: 'Knight of the Dying Sun',
  bossHp: 1000,
  bossMaxHp: 1000,
  bossTrailHp: 1000,
  bossPhase: 1,
  bossStaggered: false,
  useEclipseBackdrop: false,
  lastBossDamage: 0,
  lastBossDamageTimer: 0,
  tutorial: {
    step: 'ATTACKS',
    lightLanded: false,
    heavyLanded: false,
    stanceBroken: false,
    dodgeSuccess: false,
    weaponsTried: ['longsword'],
    flaskUsed: false,
    atFogGate: false,
  },
  calloutBanner: null,
  stats: {
    elapsedSeconds: 0,
    hitsLanded: 0,
    heavyHitsLanded: 0,
    criticalRipostes: 0,
    perfectDodges: 0,
    flasksUsed: 0,
    damageDealt: 0,
    weaponId: 'longsword',
    difficulty: 'STANDARD',
    encounter: 'MALAKOR',
  },
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [selectedWeapon, setSelectedWeapon] = useState<WeaponId>('longsword');
  const [selectedEncounter, setSelectedEncounter] = useState<EncounterMode>('MALAKOR');
  const [selectedDifficulty, setSelectedDifficulty] = useState<DifficultyMode>('STANDARD');
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [muted, setMuted] = useState(false);
  const [backdropFailed, setBackdropFailed] = useState(false);

  const selectedWeaponRef = useRef(selectedWeapon);
  selectedWeaponRef.current = selectedWeapon;

  const selectedEncounterRef = useRef(selectedEncounter);
  selectedEncounterRef.current = selectedEncounter;

  const selectedDifficultyRef = useRef(selectedDifficulty);
  selectedDifficultyRef.current = selectedDifficulty;

  const hudScreenRef = useRef(hud.screen);
  hudScreenRef.current = hud.screen;

  const hudEncounterRef = useRef(hud.encounter);
  hudEncounterRef.current = hud.encounter;

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundEngine.setMuted(next);
      return next;
    });
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new GameEngine(canvas, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;
    engine.start();

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine) return;

      if (e.code === 'KeyM') {
        toggleMute();
        return;
      }

      const screen = hudScreenRef.current;

      if (screen === 'TITLE') {
        if (e.code === 'Enter') {
          e.preventDefault();
          engine.startGame(
            selectedEncounterRef.current,
            selectedWeaponRef.current,
            selectedDifficultyRef.current
          );
        }
        return;
      }

      if (e.code === 'Escape') {
        e.preventDefault();
        if (screen === 'PLAYING') engine.setPaused(true);
        else if (screen === 'PAUSED') engine.setPaused(false);
        return;
      }

      if (screen !== 'PLAYING') return;

      switch (e.code) {
        case 'KeyA':
        case 'ArrowLeft':
          engine.setHeldKey('left', true);
          break;
        case 'KeyD':
        case 'ArrowRight':
          engine.setHeldKey('right', true);
          break;
        case 'Space':
        case 'ShiftLeft':
        case 'ShiftRight':
          e.preventDefault();
          if (!e.repeat) engine.triggerAction('DODGE');
          break;
        case 'KeyJ':
          if (!e.repeat) engine.triggerAction('LIGHT');
          break;
        case 'KeyK':
          if (!e.repeat) engine.triggerAction('HEAVY');
          break;
        case 'KeyE':
          if (!e.repeat) {
            if (hudEncounterRef.current === 'TUTORIAL') {
              engine.triggerAction('INTERACT');
            } else {
              engine.triggerAction('HEAVY');
            }
          }
          break;
        case 'KeyR':
        case 'KeyQ':
          if (!e.repeat) engine.triggerAction('FLASK');
          break;
        case 'Digit1':
          engine.switchWeapon('daggers');
          setSelectedWeapon('daggers');
          break;
        case 'Digit2':
          engine.switchWeapon('longsword');
          setSelectedWeapon('longsword');
          break;
        case 'Digit3':
          engine.switchWeapon('spear');
          setSelectedWeapon('spear');
          break;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine) return;

      if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
        engine.setHeldKey('left', false);
      } else if (e.code === 'KeyD' || e.code === 'ArrowRight') {
        engine.setHeldKey('right', false);
      }
    };

    const clearInputs = () => {
      engineRef.current?.clearHeldKeys();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearInputs);
    document.addEventListener('visibilitychange', clearInputs);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearInputs);
      document.removeEventListener('visibilitychange', clearInputs);
    };
  }, [toggleMute]);

  const handleStart = (enc: EncounterMode) => {
    if (enc !== 'TUTORIAL') {
      setSelectedEncounter(enc);
    }
    engineRef.current?.startGame(enc, selectedWeapon, selectedDifficulty);
  };

  const handleSwitchWeapon = (id: WeaponId) => {
    setSelectedWeapon(id);
    engineRef.current?.switchWeapon(id);
  };

  const handleSelectEncounter = (enc: EncounterMode) => {
    setSelectedEncounter(enc);
    engineRef.current?.setTitleSelection(enc, selectedDifficulty);
  };

  const handleSelectDifficulty = (diff: DifficultyMode) => {
    setSelectedDifficulty(diff);
    engineRef.current?.setTitleSelection(selectedEncounter, diff);
  };

  const handleDirectSwitchBoss = (enc: EncounterMode) => {
    if (enc !== 'TUTORIAL') {
      setSelectedEncounter(enc);
    }
    engineRef.current?.startGame(enc, selectedWeapon, selectedDifficulty);
  };

  const handleRetryBoss = (overrideDiff?: DifficultyMode) => {
    const diff = overrideDiff ?? selectedDifficulty;
    if (overrideDiff) {
      setSelectedDifficulty(overrideDiff);
    }
    const enc = hud.encounter === 'TUTORIAL' ? selectedEncounter : hud.encounter;
    engineRef.current?.startGame(enc, selectedWeapon, diff);
  };

  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (hud.screen !== 'PLAYING') return;
    if (e.button === 0) {
      engineRef.current?.triggerAction('LIGHT');
    } else if (e.button === 2) {
      engineRef.current?.triggerAction('HEAVY');
    }
  };

  const showEclipse =
    hud.screen === 'TITLE'
      ? selectedDifficulty === 'NIGHTMARE' || selectedEncounter === 'SUNLESS'
      : hud.useEclipseBackdrop;

  return (
    <main className="relative w-screen h-screen bg-[#07080c] flex items-center justify-center overflow-hidden">
      {/* 16:9 Layered Arena Stage: Illustrated Gothic Backdrop + Crisp Pixel Foreground Canvas */}
      <div className="relative w-full h-full max-w-[177.78vh] max-h-[56.25vw] aspect-video flex items-center justify-center overflow-hidden bg-gradient-to-b from-[#0b0d14] via-[#131724] to-[#090a0e]">
        {!backdropFailed && (
          <>
            <img
              src={BACKDROP_STANDARD}
              alt="Moonlit Gothic Cathedral Sanctuary"
              referrerPolicy="no-referrer"
              onError={() => setBackdropFailed(true)}
              className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none"
            />
            <img
              src={BACKDROP_ECLIPSE}
              alt="Eclipsed Abyssal Sanctuary"
              referrerPolicy="no-referrer"
              onError={() => setBackdropFailed(true)}
              className={`absolute inset-0 w-full h-full object-cover pointer-events-none select-none transition-opacity duration-700 ${
                showEclipse ? 'opacity-100' : 'opacity-0'
              }`}
            />
          </>
        )}

        {/* Subtle atmospheric darkening scrim so foreground pixel sprites pop crisply */}
        <div className="absolute inset-0 bg-[#080a10]/28 pointer-events-none" />

        <canvas
          ref={canvasRef}
          onMouseDown={handleCanvasMouseDown}
          onContextMenu={(e) => e.preventDefault()}
          className="pixel-canvas relative z-1 w-full h-full cursor-crosshair"
        />
      </div>

      {hud.screen === 'TITLE' && (
        <TitleScreen
          selectedWeapon={selectedWeapon}
          selectedEncounter={selectedEncounter}
          selectedDifficulty={selectedDifficulty}
          onSelectWeapon={handleSwitchWeapon}
          onSelectEncounter={handleSelectEncounter}
          onSelectDifficulty={handleSelectDifficulty}
          onStart={handleStart}
          muted={muted}
          onToggleMute={toggleMute}
        />
      )}

      {(hud.screen === 'PLAYING' || hud.screen === 'PAUSED') && (
        <GameHud
          hud={hud}
          muted={muted}
          onToggleMute={toggleMute}
          onPause={() => engineRef.current?.setPaused(hud.screen !== 'PAUSED')}
          onSwitchWeapon={handleSwitchWeapon}
          onSwitchBoss={handleDirectSwitchBoss}
          onEnterBoss={() => engineRef.current?.enterBossFromTutorial()}
        />
      )}

      {hud.screen === 'PAUSED' && (
        <PauseModal
          encounter={hud.encounter}
          difficulty={hud.difficulty}
          onResume={() => engineRef.current?.setPaused(false)}
          onRestart={() =>
            engineRef.current?.startGame(hud.encounter, selectedWeapon, selectedDifficulty)
          }
          onSwitchEncounter={handleDirectSwitchBoss}
          onReturnTitle={() => engineRef.current?.returnToTitle()}
        />
      )}

      {(hud.screen === 'VICTORY' || hud.screen === 'DEFEAT') && (
        <EndModal
          outcome={hud.screen}
          stats={hud.stats}
          bossName={hud.bossName}
          bossRemainingHp={hud.bossHp}
          bossMaxHp={hud.bossMaxHp}
          maxFlasks={hud.maxFlasks}
          onRetryBoss={handleRetryBoss}
          onSwitchEncounter={handleDirectSwitchBoss}
          onGoTraining={() =>
            engineRef.current?.startGame('TUTORIAL', selectedWeapon, selectedDifficulty)
          }
          onReturnTitle={() => engineRef.current?.returnToTitle()}
        />
      )}
    </main>
  );
}

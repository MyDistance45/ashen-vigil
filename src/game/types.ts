export type GameScreen = 'TITLE' | 'PLAYING' | 'PAUSED' | 'VICTORY' | 'DEFEAT';

export type EncounterMode = 'TUTORIAL' | 'MALAKOR' | 'SUNLESS' | 'GAUNTLET';

export type BossId = 'malakor' | 'sunless';

export type DifficultyMode = 'STANDARD' | 'NIGHTMARE';

export type WeaponId = 'daggers' | 'longsword' | 'spear';

export interface AttackFrameData {
  name: string;
  damage: number;
  poiseDamage: number;
  staminaCost: number;
  startup: number;
  active: number;
  recovery: number;
  lungeDistance: number;
  reachBonus: number;
  hitstop: number;
  shake: number;
  canChainAt?: number;
}

export interface WeaponSpec {
  id: WeaponId;
  name: string;
  archetype: string;
  summary: string;
  reach: number;
  moveSpeed: number;
  rollStamina: number;
  rollDuration: number;
  rollIFrameStart: number;
  rollIFrameEnd: number;
  rollDistance: number;
  maxLightCombo: number;
  lightChain: AttackFrameData[];
  heavyAttack: AttackFrameData;
  ratings: {
    range: number;
    speed: number;
    mobility: number;
    impact: number;
  };
}

export type PlayerActionState =
  | 'IDLE'
  | 'WALK'
  | 'ROLL'
  | 'LIGHT_ATTACK'
  | 'HEAVY_ATTACK'
  | 'FLASK'
  | 'HITSTUN';

export interface PlayerEntity {
  x: number;
  y: number;
  vx: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  trailHp: number;
  stamina: number;
  maxStamina: number;
  staminaRegenDelay: number;
  exhaustedTimer: number;
  flasks: number;
  maxFlasks: number;
  flaskHealedThisAction: boolean;
  weaponId: WeaponId;
  state: PlayerActionState;
  stateTimer: number;
  stateDuration: number;
  comboStep: number;
  comboResetTimer: number;
  attackHasHit: boolean;
  hitFlashTimer: number;
  invulnTimer: number;
  walkCycle: number;
  afterimages: Array<{ x: number; y: number; facing: 1 | -1; alpha: number; state: PlayerActionState }>;
}

export type BossPhase = 1 | 2;

export type BossPatternId =
  // Malakor patterns
  | 'SWEEP_CLEAVE'
  | 'CROSS_COMBO'
  | 'LUNGING_THRUST'
  | 'OVERHEAD_CRUSHER'
  | 'CINDER_CHAIN'
  | 'METEOR_PLUNGE'
  | 'SEARING_DASH'
  | 'JUDGMENT_SLAM'
  | 'ABYSSAL_BLITZ'
  | 'SOLAR_GUILLOTINE'
  | 'ASHEN_TEMPEST'
  | 'ECLIPSE_PIERCE'
  // Sunless (Abyssal Wolf Beast) patterns
  | 'BEAST_CLAW_COMBO'
  | 'FANG_LUNGE'
  | 'PROWL_POUNCE'
  | 'TAIL_WHIRL'
  | 'RAVENOUS_TRIPLE_REND'
  | 'ABYSSAL_HOWL_NOVA'
  | 'ECLIPSE_LEAP'
  | 'PHANTOM_POUNCE'
  | 'SAVAGE_CROSS_REND';

export type BossActionState =
  | 'IDLE'
  | 'STALK'
  | 'RETREAT'
  | 'WINDUP'
  | 'ACTIVE'
  | 'RECOVERY'
  | 'AIRBORNE'
  | 'STAGGERED'
  | 'PHASE_TRANSITION'
  | 'DEAD';

export interface BossEntity {
  id: BossId;
  name: string;
  subtitle: string;
  x: number;
  y: number;
  vx: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  trailHp: number;
  poise: number;
  maxPoise: number;
  poiseRegenDelay: number;
  phase: BossPhase;
  phaseTransitioned: boolean;
  state: BossActionState;
  stateTimer: number;
  stateDuration: number;
  currentPattern: BossPatternId | null;
  patternStep: number;
  patternHasHit: boolean;
  attackCooldown: number;
  hitFlashTimer: number;
  walkCycle: number;
  targetX: number;
  bladeGleam: number;
  floorCrack: {
    x: number;
    radius: number;
    intensity: number;
    color?: string;
  } | null;
}

export interface TrainingDummyEntity {
  x: number;
  y: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  poise: number;
  maxPoise: number;
  state: 'IDLE' | 'WINDUP' | 'ACTIVE' | 'RECOVERY' | 'STAGGERED';
  stateTimer: number;
  stateDuration: number;
  attackTimer: number;
  hasHit: boolean;
  hitFlashTimer: number;
}

export type TutorialStepId = 'ATTACKS' | 'DODGE' | 'WEAPONS' | 'FOG_GATE';

export interface TutorialProgress {
  step: TutorialStepId;
  lightLanded: boolean;
  heavyLanded: boolean;
  stanceBroken: boolean;
  dodgeSuccess: boolean;
  weaponsTried: WeaponId[];
  flaskUsed: boolean;
  atFogGate: boolean;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
}

export interface SlashArc {
  x: number;
  y: number;
  facing: 1 | -1;
  kind:
    | 'DAGGER'
    | 'SWORD'
    | 'SPEAR'
    | 'BOSS_SWEEP'
    | 'BOSS_SLAM'
    | 'BOSS_THRUST'
    | 'SHOCKWAVE'
    | 'CLAW'
    | 'BITE';
  life: number;
  maxLife: number;
  reach: number;
  color: string;
  isHeavy: boolean;
}

export interface FloatingCallout {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface RunStats {
  elapsedSeconds: number;
  hitsLanded: number;
  heavyHitsLanded: number;
  criticalRipostes: number;
  perfectDodges: number;
  flasksUsed: number;
  damageDealt: number;
  weaponId: WeaponId;
  difficulty: DifficultyMode;
  encounter: EncounterMode;
}

export interface HudSnapshot {
  screen: GameScreen;
  encounter: EncounterMode;
  difficulty: DifficultyMode;
  gauntletStage: 1 | 2;
  playerHp: number;
  playerMaxHp: number;
  playerTrailHp: number;
  playerStamina: number;
  playerMaxStamina: number;
  playerExhausted: boolean;
  flasks: number;
  maxFlasks: number;
  weaponId: WeaponId;
  bossActive: boolean;
  bossId: BossId;
  bossName: string;
  bossSubtitle: string;
  bossHp: number;
  bossMaxHp: number;
  bossTrailHp: number;
  bossPhase: BossPhase;
  bossStaggered: boolean;
  useEclipseBackdrop: boolean;
  lastBossDamage: number;
  lastBossDamageTimer: number;
  tutorial: TutorialProgress;
  calloutBanner: string | null;
  stats: RunStats;
}

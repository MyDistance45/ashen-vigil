import { soundEngine } from './audio';
import {
  ARENA_LEFT,
  ARENA_RIGHT,
  FLOOR_Y,
  RENDER_SCALE,
  renderArenaOverlay,
  renderBoss,
  renderCallouts,
  renderFloorCrack,
  renderParticles,
  renderPlayer,
  renderSlashArcs,
  renderTrainingDummy,
  VIRTUAL_HEIGHT,
  VIRTUAL_WIDTH,
} from './pixelSprites';
import {
  AttackFrameData,
  BossEntity,
  BossId,
  BossPatternId,
  DifficultyMode,
  EncounterMode,
  FloatingCallout,
  GameScreen,
  HudSnapshot,
  Particle,
  PlayerEntity,
  RunStats,
  SlashArc,
  TrainingDummyEntity,
  WeaponId,
} from './types';
import { WEAPONS } from './weapons';

type BufferedAction = 'DODGE' | 'LIGHT' | 'HEAVY' | 'FLASK' | 'INTERACT';

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private onHudUpdate: (snapshot: HudSnapshot) => void;

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private elapsedTime = 0;
  private hudSyncAccumulator = 0;

  private screen: GameScreen = 'TITLE';
  private encounter: EncounterMode = 'MALAKOR';
  private difficulty: DifficultyMode = 'STANDARD';
  private gauntletStage: 1 | 2 = 1;
  private gauntletTransitionTimer = 0;
  private titlePreviewBoss: BossId = 'malakor';

  private held = { left: false, right: false };
  private bufferedAction: BufferedAction | null = null;
  private bufferTimer = 0;

  private hitstopTimer = 0;
  private shakeTimer = 0;
  private shakeIntensity = 0;
  private phase2VisualBlend = 0;

  private player: PlayerEntity;
  private boss: BossEntity;
  private dummy: TrainingDummyEntity;

  private particles: Particle[] = [];
  private slashArcs: SlashArc[] = [];
  private callouts: FloatingCallout[] = [];

  private calloutBanner: string | null = null;
  private calloutBannerTimer = 0;
  private lastBossDamage = 0;
  private lastBossDamageTimer = 0;
  private dodgedAttackIds = new Set<string>();
  private currentAttackToken = 0;

  private tutorial = {
    step: 'ATTACKS' as 'ATTACKS' | 'DODGE' | 'WEAPONS' | 'FOG_GATE',
    lightLanded: false,
    heavyLanded: false,
    stanceBroken: false,
    dodgeSuccess: false,
    weaponsTried: ['longsword'] as WeaponId[],
    flaskUsed: false,
    atFogGate: false,
  };

  private stats: RunStats = {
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
  };

  constructor(canvas: HTMLCanvasElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.canvas = canvas;
    this.canvas.width = VIRTUAL_WIDTH * RENDER_SCALE;
    this.canvas.height = VIRTUAL_HEIGHT * RENDER_SCALE;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize 2D context');
    }
    ctx.imageSmoothingEnabled = false;
    this.ctx = ctx;
    this.onHudUpdate = onHudUpdate;

    this.player = this.createPlayer('longsword', 'STANDARD');
    this.boss = this.createBoss('malakor', 'STANDARD');
    this.dummy = this.createDummy();

    this.seedAmbientEmbers();
  }

  private createPlayer(weaponId: WeaponId, difficulty: DifficultyMode): PlayerEntity {
    const flaskCount = difficulty === 'NIGHTMARE' ? 4 : 3;
    return {
      x: 130,
      y: FLOOR_Y,
      vx: 0,
      facing: 1,
      hp: 100,
      maxHp: 100,
      trailHp: 100,
      stamina: 100,
      maxStamina: 100,
      staminaRegenDelay: 0,
      exhaustedTimer: 0,
      flasks: flaskCount,
      maxFlasks: flaskCount,
      flaskHealedThisAction: false,
      weaponId,
      state: 'IDLE',
      stateTimer: 0,
      stateDuration: 0,
      comboStep: 0,
      comboResetTimer: 0,
      attackHasHit: false,
      hitFlashTimer: 0,
      invulnTimer: 0,
      walkCycle: 0,
      afterimages: [],
    };
  }

  private createBoss(bossId: BossId, difficulty: DifficultyMode): BossEntity {
    const isNightmare = difficulty === 'NIGHTMARE';

    if (bossId === 'sunless') {
      const maxHp = isNightmare ? 1050 : 950;
      return {
        id: 'sunless',
        name: 'Sunless',
        subtitle: isNightmare ? 'Ravenous Eclipse' : 'Hound of the Abyss',
        x: 356,
        y: FLOOR_Y,
        vx: 0,
        facing: -1,
        hp: maxHp,
        maxHp,
        trailHp: maxHp,
        poise: 0,
        maxPoise: isNightmare ? 105 : 85,
        poiseRegenDelay: 0,
        phase: isNightmare ? 2 : 1,
        phaseTransitioned: isNightmare,
        state: 'IDLE',
        stateTimer: 0,
        stateDuration: 0.45,
        currentPattern: null,
        patternStep: 0,
        patternHasHit: false,
        attackCooldown: isNightmare ? 0.55 : 0.65,
        hitFlashTimer: 0,
        walkCycle: 0,
        targetX: 356,
        bladeGleam: 0,
        floorCrack: null,
      };
    }

    // Malakor (Nightmare tuned down from 1200 -> 1100 HP)
    const maxHp = isNightmare ? 1100 : 1000;
    return {
      id: 'malakor',
      name: 'Malakor',
      subtitle: isNightmare ? 'Eclipse of the Dying Sun' : 'Knight of the Dying Sun',
      x: 356,
      y: FLOOR_Y,
      vx: 0,
      facing: -1,
      hp: maxHp,
      maxHp,
      trailHp: maxHp,
      poise: 0,
      maxPoise: isNightmare ? 115 : 100,
      poiseRegenDelay: 0,
      phase: isNightmare ? 2 : 1,
      phaseTransitioned: isNightmare,
      state: 'IDLE',
      stateTimer: 0,
      stateDuration: 0.55,
      currentPattern: null,
      patternStep: 0,
      patternHasHit: false,
      attackCooldown: isNightmare ? 0.62 : 0.72,
      hitFlashTimer: 0,
      walkCycle: 0,
      targetX: 356,
      bladeGleam: 0,
      floorCrack: null,
    };
  }

  private createDummy(): TrainingDummyEntity {
    return {
      x: 295,
      y: FLOOR_Y,
      facing: -1,
      hp: 500,
      maxHp: 500,
      poise: 0,
      maxPoise: 70,
      state: 'IDLE',
      stateTimer: 0,
      stateDuration: 0,
      attackTimer: 1.6,
      hasHit: false,
      hitFlashTimer: 0,
    };
  }

  private seedAmbientEmbers(): void {
    for (let i = 0; i < 28; i++) {
      this.particles.push({
        x: Math.random() * VIRTUAL_WIDTH,
        y: Math.random() * FLOOR_Y,
        vx: (Math.random() - 0.5) * 10,
        vy: -8 - Math.random() * 14,
        size: Math.random() < 0.7 ? 1 : 2,
        color: Math.random() < 0.5 ? '#d99b38' : '#7b8299',
        alpha: 0.45,
        life: Math.random() * 4,
        maxLife: 4,
        gravity: -1,
      });
    }
  }

  public start(): void {
    if (this.rafId !== null) return;
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Math.min(Math.max(rawDt, 0), 0.05);
      this.update(dt);
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
    this.emitHud();
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public setTitleSelection(encounter: EncounterMode, difficulty: DifficultyMode): void {
    this.difficulty = difficulty;
    if (encounter !== 'TUTORIAL') {
      this.encounter = encounter;
      this.titlePreviewBoss = encounter === 'SUNLESS' ? 'sunless' : 'malakor';
    }
    if (this.screen === 'TITLE') {
      this.boss = this.createBoss(this.titlePreviewBoss, difficulty);
      this.player = this.createPlayer(this.player.weaponId, difficulty);
      this.phase2VisualBlend = difficulty === 'NIGHTMARE' ? 1 : 0;
      this.emitHud();
    }
  }

  public startGame(
    encounter: EncounterMode,
    weaponId: WeaponId,
    difficulty: DifficultyMode = this.difficulty
  ): void {
    this.encounter = encounter;
    this.difficulty = difficulty;
    this.gauntletStage = 1;
    this.gauntletTransitionTimer = 0;
    this.screen = 'PLAYING';
    this.player = this.createPlayer(weaponId, difficulty);

    const initialBossId: BossId = encounter === 'SUNLESS' ? 'sunless' : 'malakor';
    this.boss = this.createBoss(initialBossId, difficulty);
    this.dummy = this.createDummy();

    this.slashArcs = [];
    this.callouts = [];
    this.hitstopTimer = 0;
    this.shakeTimer = 0;
    this.phase2VisualBlend =
      encounter !== 'TUTORIAL' && difficulty === 'NIGHTMARE' ? 1 : 0;
    this.lastBossDamage = 0;
    this.lastBossDamageTimer = 0;
    this.dodgedAttackIds.clear();

    this.tutorial = {
      step: 'ATTACKS',
      lightLanded: false,
      heavyLanded: false,
      stanceBroken: false,
      dodgeSuccess: false,
      weaponsTried: [weaponId],
      flaskUsed: false,
      atFogGate: false,
    };

    this.stats = {
      elapsedSeconds: 0,
      hitsLanded: 0,
      heavyHitsLanded: 0,
      criticalRipostes: 0,
      perfectDodges: 0,
      flasksUsed: 0,
      damageDealt: 0,
      weaponId,
      difficulty,
      encounter,
    };

    if (encounter === 'TUTORIAL') {
      this.player.x = 148;
      this.showBanner('THE ASH COURTYARD — TRAINING GROUNDS', 2.2);
    } else {
      this.player.x = 110;
      this.boss.x = 360;
      if (difficulty === 'NIGHTMARE') {
        if (initialBossId === 'sunless') {
          soundEngine.playHowl();
          this.showBanner('NIGHTMARE · SUNLESS, RAVENOUS ECLIPSE', 2.5);
        } else {
          soundEngine.playPhaseTransition();
          this.showBanner('NIGHTMARE · MALAKOR, ECLIPSE OF THE DYING SUN', 2.5);
        }
      } else if (encounter === 'GAUNTLET') {
        this.showBanner('GAUNTLET I · MALAKOR, KNIGHT OF THE DYING SUN', 2.3);
      } else if (initialBossId === 'sunless') {
        soundEngine.playHowl();
        this.showBanner('SUNLESS, HOUND OF THE ABYSS', 2.3);
      } else {
        this.showBanner('MALAKOR, KNIGHT OF THE DYING SUN', 2.3);
      }
    }

    this.emitHud();
  }

  public enterBossFromTutorial(): void {
    const targetEncounter: EncounterMode =
      this.titlePreviewBoss === 'sunless' ? 'SUNLESS' : 'MALAKOR';
    this.startGame(targetEncounter, this.player.weaponId, this.difficulty);
  }

  public switchWeapon(weaponId: WeaponId): void {
    if (this.screen === 'TITLE') {
      this.player.weaponId = weaponId;
      this.stats.weaponId = weaponId;
      return;
    }
    if (this.encounter !== 'TUTORIAL') return;
    if (this.player.state !== 'IDLE' && this.player.state !== 'WALK') return;
    this.player.weaponId = weaponId;
    this.stats.weaponId = weaponId;
    this.player.comboStep = 0;
    if (!this.tutorial.weaponsTried.includes(weaponId)) {
      this.tutorial.weaponsTried.push(weaponId);
    }
    if (
      this.tutorial.step === 'WEAPONS' &&
      this.tutorial.weaponsTried.length >= 2
    ) {
      this.tutorial.step = 'FOG_GATE';
      this.showBanner('TRIALS COMPLETE — STEP INTO THE FOG GATE', 2.4);
    }
    this.spawnBurst(this.player.x, this.player.y - 16, '#f5c451', 8);
    soundEngine.playWeaponSwap();
    this.emitHud();
  }

  public setPaused(paused: boolean): void {
    if (this.screen !== 'PLAYING' && this.screen !== 'PAUSED') return;
    this.screen = paused ? 'PAUSED' : 'PLAYING';
    this.clearHeldKeys();
    this.emitHud();
  }

  public returnToTitle(): void {
    this.screen = 'TITLE';
    this.player = this.createPlayer(this.player.weaponId, this.difficulty);
    this.boss = this.createBoss(this.titlePreviewBoss, this.difficulty);
    this.phase2VisualBlend = this.difficulty === 'NIGHTMARE' ? 1 : 0;
    this.clearHeldKeys();
    this.emitHud();
  }

  public setHeldKey(dir: 'left' | 'right', down: boolean): void {
    this.held[dir] = down;
  }

  public clearHeldKeys(): void {
    this.held.left = false;
    this.held.right = false;
    this.bufferedAction = null;
    this.bufferTimer = 0;
  }

  public triggerAction(action: BufferedAction): void {
    if (this.screen !== 'PLAYING') return;
    this.bufferedAction = action;
    this.bufferTimer = 0.16;
  }

  private showBanner(text: string, duration: number): void {
    this.calloutBanner = text;
    this.calloutBannerTimer = duration;
  }

  private addShake(intensity: number, duration = 0.18): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTimer = Math.max(this.shakeTimer, duration);
  }

  private spawnBurst(
    x: number,
    y: number,
    color: string,
    count: number,
    speed = 80
  ): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const mag = (0.3 + Math.random() * 0.85) * speed;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * mag,
        vy: Math.sin(ang) * mag - 25,
        size: Math.random() < 0.6 ? 2 : 1,
        color,
        alpha: 1,
        life: 0.25 + Math.random() * 0.35,
        maxLife: 0.6,
        gravity: 190,
      });
    }
  }

  private spawnCallout(x: number, y: number, text: string, color: string, scale = 1): void {
    this.callouts.push({
      x,
      y,
      vy: -24,
      text,
      color,
      life: 0.85,
      maxLife: 0.85,
      scale,
    });
  }

  private update(dt: number): void {
    this.elapsedTime += dt;
    this.updateParticles(dt);

    if (this.screen === 'TITLE') {
      this.boss.walkCycle += dt;
      return;
    }

    if (this.screen !== 'PLAYING') {
      return;
    }

    if (this.calloutBannerTimer > 0) {
      this.calloutBannerTimer -= dt;
      if (this.calloutBannerTimer <= 0) {
        this.calloutBanner = null;
      }
    }

    if (this.lastBossDamageTimer > 0) {
      this.lastBossDamageTimer -= dt;
      if (this.lastBossDamageTimer <= 0) {
        this.lastBossDamage = 0;
      }
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      if (this.shakeTimer === 0) this.shakeIntensity = 0;
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return;
    }

    if (this.encounter !== 'TUTORIAL') {
      this.stats.elapsedSeconds += dt;
    }

    // Handle Gauntlet Stage 1 -> Stage 2 Transition
    if (this.gauntletTransitionTimer > 0) {
      this.gauntletTransitionTimer -= dt;
      if (this.gauntletTransitionTimer <= 0) {
        this.gauntletStage = 2;
        this.boss = this.createBoss('sunless', this.difficulty);
        this.boss.x = 370;
        this.player.x = 110;
        this.player.facing = 1;
        this.player.flasks = Math.min(this.player.maxFlasks, this.player.flasks + 1);
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 30);
        this.dodgedAttackIds.clear();
        soundEngine.playHowl();
        this.spawnBurst(this.boss.x, FLOOR_Y - 24, '#a88bff', 22, 130);
        this.showBanner(
          this.difficulty === 'NIGHTMARE'
            ? 'GAUNTLET II · SUNLESS, RAVENOUS ECLIPSE'
            : 'GAUNTLET II · SUNLESS, HOUND OF THE ABYSS',
          2.5
        );
        this.emitHud();
      }
      this.updatePlayer(dt);
      this.slashArcs = this.slashArcs.filter((a) => {
        a.life -= dt;
        return a.life > 0;
      });
      this.callouts = this.callouts.filter((c) => {
        c.y += c.vy * dt;
        c.life -= dt;
        return c.life > 0;
      });
      return;
    }

    const targetP2 = this.encounter !== 'TUTORIAL' && this.boss.phase === 2 ? 1 : 0;
    this.phase2VisualBlend += (targetP2 - this.phase2VisualBlend) * Math.min(1, dt * 2.5);

    this.updatePlayer(dt);

    if (this.encounter === 'TUTORIAL') {
      this.updateTutorialDummy(dt);
      this.resolveBodySeparation(this.dummy.x, 16);
      this.tutorial.atFogGate = this.player.x >= 398;
      if (this.tutorial.atFogGate && this.tutorial.step === 'FOG_GATE' && this.player.x >= 426) {
        this.enterBossFromTutorial();
        return;
      }
    } else {
      this.updateBoss(dt);
      if (this.boss.state !== 'DEAD' && this.boss.state !== 'AIRBORNE') {
        const minBodySep = this.boss.id === 'sunless' ? 24 : 20;
        this.resolveBodySeparation(this.boss.x, minBodySep);
      }
    }

    this.slashArcs = this.slashArcs.filter((arc) => {
      arc.life -= dt;
      return arc.life > 0;
    });
    this.callouts = this.callouts.filter((c) => {
      c.y += c.vy * dt;
      c.vy *= 0.94;
      c.life -= dt;
      return c.life > 0;
    });

    this.hudSyncAccumulator += dt;
    if (this.hudSyncAccumulator >= 0.032) {
      this.hudSyncAccumulator = 0;
      this.emitHud();
    }
  }

  private updateParticles(dt: number): void {
    if (this.particles.length < 34 && Math.random() < 0.42) {
      const isP2 = this.phase2VisualBlend > 0.5;
      const isSunless = this.boss.id === 'sunless' && this.encounter !== 'TUTORIAL';
      this.particles.push({
        x: Math.random() * VIRTUAL_WIDTH,
        y: FLOOR_Y - 2,
        vx: (Math.random() - 0.5) * 14,
        vy: -10 - Math.random() * 18,
        size: Math.random() < 0.75 ? 1 : 2,
        color: isSunless
          ? isP2
            ? '#c98aff'
            : '#7f89b0'
          : isP2
          ? Math.random() < 0.6
            ? '#ff7c43'
            : '#f5c451'
          : Math.random() < 0.5
          ? '#d99b38'
          : '#737c91',
        alpha: isP2 ? 0.68 : 0.42,
        life: 3.5,
        maxLife: 3.5,
        gravity: -2,
      });
    }

    this.particles = this.particles.filter((p) => {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
      p.life -= dt;
      return p.life > 0;
    });
  }

  private resolveBodySeparation(targetX: number, minDist: number): void {
    if (this.player.invulnTimer > 0) return;

    const dx = this.player.x - targetX;
    const dist = Math.abs(dx);
    if (dist < minDist) {
      const pushDir = dx >= 0 ? 1 : -1;
      const overlap = minDist - dist;
      this.player.x = Math.max(
        ARENA_LEFT,
        Math.min(ARENA_RIGHT, this.player.x + pushDir * overlap)
      );
    }
  }

  private spendStamina(cost: number): boolean {
    if (this.player.exhaustedTimer > 0 || this.player.stamina <= 0) {
      return false;
    }
    this.player.stamina -= cost;
    this.player.staminaRegenDelay = 0.64;
    if (this.player.stamina <= 0) {
      this.player.stamina = 0;
      this.player.exhaustedTimer = 1.05;
    }
    return true;
  }

  private updatePlayer(dt: number): void {
    const p = this.player;
    const weapon = WEAPONS[p.weaponId];

    if (p.trailHp > p.hp) {
      p.trailHp = Math.max(p.hp, p.trailHp - 45 * dt);
    } else {
      p.trailHp = p.hp;
    }

    if (p.hitFlashTimer > 0) p.hitFlashTimer = Math.max(0, p.hitFlashTimer - dt);
    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.comboResetTimer > 0) {
      p.comboResetTimer -= dt;
      if (p.comboResetTimer <= 0) p.comboStep = 0;
    }

    p.afterimages = p.afterimages.filter((img) => {
      img.alpha -= dt * 3.8;
      return img.alpha > 0;
    });

    if (p.exhaustedTimer > 0) {
      p.exhaustedTimer = Math.max(0, p.exhaustedTimer - dt);
    } else if (p.staminaRegenDelay > 0) {
      p.staminaRegenDelay = Math.max(0, p.staminaRegenDelay - dt);
    } else if (p.state === 'IDLE' || p.state === 'WALK') {
      p.stamina = Math.min(p.maxStamina, p.stamina + 38 * dt);
    } else if (p.state === 'FLASK') {
      p.stamina = Math.min(p.maxStamina, p.stamina + 14 * dt);
    }

    if (this.bufferTimer > 0) {
      this.bufferTimer -= dt;
      if (this.bufferTimer <= 0) {
        this.bufferedAction = null;
      }
    }

    const canActFromIdle = p.state === 'IDLE' || p.state === 'WALK';
    const currentLight = weapon.lightChain[Math.min(p.comboStep, weapon.lightChain.length - 1)];
    const canChainLight =
      p.state === 'LIGHT_ATTACK' &&
      weapon.maxLightCombo > 1 &&
      p.comboStep + 1 < weapon.maxLightCombo &&
      currentLight.canChainAt !== undefined &&
      p.stateTimer >= currentLight.canChainAt;

    if (this.bufferedAction) {
      if (this.bufferedAction === 'INTERACT') {
        if (this.encounter === 'TUTORIAL' && this.tutorial.atFogGate) {
          this.bufferedAction = null;
          this.enterBossFromTutorial();
          return;
        }
        this.bufferedAction = 'HEAVY';
      }

      if (canActFromIdle) {
        const act = this.bufferedAction;
        if (act === 'DODGE' && this.spendStamina(weapon.rollStamina)) {
          this.bufferedAction = null;
          this.startRoll();
        } else if (act === 'LIGHT' && this.spendStamina(weapon.lightChain[0].staminaCost)) {
          this.bufferedAction = null;
          this.startLightAttack(0);
        } else if (act === 'HEAVY' && this.spendStamina(weapon.heavyAttack.staminaCost)) {
          this.bufferedAction = null;
          this.startHeavyAttack();
        } else if (act === 'FLASK' && p.flasks > 0 && p.hp < p.maxHp) {
          this.bufferedAction = null;
          this.startFlask();
        } else if (
          act === 'FLASK' &&
          this.encounter === 'TUTORIAL' &&
          p.flasks > 0 &&
          !this.tutorial.flaskUsed
        ) {
          this.bufferedAction = null;
          this.startFlask();
        }
      } else if (canChainLight && this.bufferedAction === 'LIGHT') {
        const nextIdx = p.comboStep + 1;
        const nextAttack = weapon.lightChain[nextIdx];
        if (this.spendStamina(nextAttack.staminaCost)) {
          this.bufferedAction = null;
          this.startLightAttack(nextIdx);
        }
      }
    }

    p.stateTimer += dt;
    const moveDir = (this.held.right ? 1 : 0) - (this.held.left ? 1 : 0);

    switch (p.state) {
      case 'IDLE':
      case 'WALK': {
        if (moveDir !== 0) {
          p.facing = moveDir > 0 ? 1 : -1;
          p.vx = moveDir * weapon.moveSpeed;
          p.x += p.vx * dt;
          p.state = 'WALK';
          p.walkCycle += dt;
        } else {
          p.vx = 0;
          p.state = 'IDLE';
        }
        break;
      }

      case 'ROLL': {
        const rollSpeed = weapon.rollDistance / weapon.rollDuration;
        const speedCurve = p.stateTimer < weapon.rollDuration * 0.72 ? 1.15 : 0.45;
        p.x += p.facing * rollSpeed * speedCurve * dt;

        if (
          p.stateTimer >= weapon.rollIFrameStart &&
          p.stateTimer <= weapon.rollIFrameEnd
        ) {
          p.invulnTimer = 0.04;
          if (Math.floor(p.stateTimer * 45) !== Math.floor((p.stateTimer - dt) * 45)) {
            p.afterimages.push({
              x: p.x,
              y: p.y,
              facing: p.facing,
              alpha: 0.9,
              state: 'ROLL',
            });
          }
        }

        if (p.stateTimer >= p.stateDuration) {
          p.state = 'IDLE';
          p.stateTimer = 0;
        }
        break;
      }

      case 'LIGHT_ATTACK':
      case 'HEAVY_ATTACK': {
        const isHeavy = p.state === 'HEAVY_ATTACK';
        const frame = isHeavy
          ? weapon.heavyAttack
          : weapon.lightChain[Math.min(p.comboStep, weapon.lightChain.length - 1)];

        if (p.stateTimer >= frame.startup * 0.5 && p.stateTimer <= frame.startup + frame.active) {
          const lungeVel = frame.lungeDistance / (frame.startup * 0.5 + frame.active);
          p.x += p.facing * lungeVel * dt;
        }

        if (
          !p.attackHasHit &&
          p.stateTimer >= frame.startup &&
          p.stateTimer <= frame.startup + frame.active
        ) {
          this.spawnPlayerSlashVisual(isHeavy, weapon.reach + frame.reachBonus);
          this.checkPlayerAttackHit(frame, isHeavy);
          p.attackHasHit = true;
        }

        if (p.stateTimer >= p.stateDuration) {
          p.state = 'IDLE';
          p.stateTimer = 0;
          p.comboResetTimer = isHeavy ? 0 : 0.35;
        }
        break;
      }

      case 'FLASK': {
        if (moveDir !== 0) {
          p.x += moveDir * weapon.moveSpeed * 0.32 * dt;
        }
        if (!p.flaskHealedThisAction && p.stateTimer >= 0.32) {
          p.flaskHealedThisAction = true;
          p.flasks = Math.max(0, p.flasks - 1);
          p.hp = Math.min(p.maxHp, p.hp + 52);
          this.stats.flasksUsed += 1;
          this.tutorial.flaskUsed = true;
          soundEngine.playFlask();
          this.spawnBurst(p.x, p.y - 16, '#f5c451', 14, 65);
          this.spawnCallout(p.x, p.y - 34, '+52 HP', '#f5c451', 1);
        }
        if (p.stateTimer >= p.stateDuration) {
          p.state = 'IDLE';
          p.stateTimer = 0;
        }
        break;
      }

      case 'HITSTUN': {
        p.x += p.vx * dt;
        p.vx *= Math.pow(0.05, dt);
        if (p.stateTimer >= p.stateDuration) {
          p.state = 'IDLE';
          p.stateTimer = 0;
        }
        break;
      }
    }

    p.x = Math.max(ARENA_LEFT, Math.min(ARENA_RIGHT, p.x));
  }

  private startRoll(): void {
    const p = this.player;
    const weapon = WEAPONS[p.weaponId];
    const moveDir = (this.held.right ? 1 : 0) - (this.held.left ? 1 : 0);
    if (moveDir !== 0) {
      p.facing = moveDir > 0 ? 1 : -1;
    }
    p.state = 'ROLL';
    p.stateTimer = 0;
    p.stateDuration = weapon.rollDuration;
    p.comboStep = 0;
    soundEngine.playDodge();
    this.spawnBurst(p.x, FLOOR_Y - 2, '#697288', 6, 45);
  }

  private startLightAttack(step: number): void {
    const p = this.player;
    const weapon = WEAPONS[p.weaponId];
    const moveDir = (this.held.right ? 1 : 0) - (this.held.left ? 1 : 0);
    if (moveDir !== 0) {
      p.facing = moveDir > 0 ? 1 : -1;
    }
    const frame = weapon.lightChain[step];
    p.state = 'LIGHT_ATTACK';
    p.stateTimer = 0;
    p.stateDuration = frame.startup + frame.active + frame.recovery;
    p.comboStep = step;
    p.attackHasHit = false;
    soundEngine.playSwing(false, p.weaponId);
  }

  private startHeavyAttack(): void {
    const p = this.player;
    const weapon = WEAPONS[p.weaponId];
    const moveDir = (this.held.right ? 1 : 0) - (this.held.left ? 1 : 0);
    if (moveDir !== 0) {
      p.facing = moveDir > 0 ? 1 : -1;
    }
    const frame = weapon.heavyAttack;
    p.state = 'HEAVY_ATTACK';
    p.stateTimer = 0;
    p.stateDuration = frame.startup + frame.active + frame.recovery;
    p.comboStep = 0;
    p.attackHasHit = false;
    soundEngine.playSwing(true, p.weaponId);
  }

  private startFlask(): void {
    const p = this.player;
    p.state = 'FLASK';
    p.stateTimer = 0;
    p.stateDuration = 0.68;
    p.flaskHealedThisAction = false;
  }

  private spawnPlayerSlashVisual(isHeavy: boolean, reach: number): void {
    const p = this.player;
    const kind =
      p.weaponId === 'daggers'
        ? 'DAGGER'
        : p.weaponId === 'spear'
        ? 'SPEAR'
        : 'SWORD';
    this.slashArcs.push({
      x: p.x + p.facing * 8,
      y: p.y - 16,
      facing: p.facing,
      kind,
      life: isHeavy ? 0.19 : 0.13,
      maxLife: isHeavy ? 0.19 : 0.13,
      reach: p.weaponId === 'spear' ? reach : reach * 0.72,
      color: isHeavy ? '#f5c451' : '#d8e0ef',
      isHeavy,
    });
  }

  private checkPlayerAttackHit(frame: AttackFrameData, isHeavy: boolean): void {
    const p = this.player;
    const weapon = WEAPONS[p.weaponId];
    const totalReach = weapon.reach + frame.reachBonus;

    if (this.encounter === 'TUTORIAL') {
      const dx = (this.dummy.x - p.x) * p.facing;
      if (dx >= -14 && dx <= totalReach + 16) {
        const isRiposte = isHeavy && this.dummy.state === 'STAGGERED';
        const dmg = isRiposte
          ? Math.round(frame.damage * 2.0)
          : this.dummy.state === 'STAGGERED'
          ? Math.round(frame.damage * 1.35)
          : frame.damage;

        this.dummy.hp = Math.max(40, this.dummy.hp - dmg);
        if (this.dummy.hp <= 40) this.dummy.hp = this.dummy.maxHp;
        this.dummy.hitFlashTimer = 0.11;

        this.hitstopTimer = isRiposte ? 0.11 : frame.hitstop;
        this.addShake(isRiposte ? 6 : frame.shake, 0.16);
        soundEngine.playHit(isHeavy, isRiposte);

        const impactX = (p.x + this.dummy.x) * 0.5 + p.facing * 8;
        this.spawnBurst(
          impactX,
          FLOOR_Y - 22,
          isRiposte ? '#f5c451' : '#e6eefc',
          isRiposte ? 18 : 10,
          isRiposte ? 140 : 90
        );
        this.spawnCallout(
          this.dummy.x,
          FLOOR_Y - 46,
          isRiposte ? `CRITICAL ${dmg}!` : `${dmg}`,
          isRiposte ? '#f5c451' : '#f2ede4',
          isRiposte ? 1.25 : 1
        );

        if (isRiposte) {
          this.dummy.state = 'IDLE';
          this.dummy.poise = 0;
        } else if (this.dummy.state !== 'STAGGERED') {
          this.dummy.poise += frame.poiseDamage;
          if (this.dummy.poise >= this.dummy.maxPoise) {
            this.dummy.poise = 0;
            this.dummy.state = 'STAGGERED';
            this.dummy.stateTimer = 0;
            this.dummy.stateDuration = 2.4;
            this.tutorial.stanceBroken = true;
            soundEngine.playStanceBreak();
            this.spawnCallout(this.dummy.x, FLOOR_Y - 58, 'STANCE BROKEN!', '#f5c451', 1.15);
          }
        }

        if (isHeavy) this.tutorial.heavyLanded = true;
        else this.tutorial.lightLanded = true;
        if (
          this.tutorial.step === 'ATTACKS' &&
          this.tutorial.lightLanded &&
          this.tutorial.heavyLanded &&
          this.tutorial.stanceBroken
        ) {
          this.tutorial.step = 'DODGE';
          this.dummy.attackTimer = 0.7;
          this.showBanner('TRIAL II: ROLL THROUGH THE STRIKE [SPACE]', 2.4);
        }
      }
      return;
    }

    // BOSS HIT CHECK
    const b = this.boss;
    if (b.state === 'DEAD' || b.state === 'AIRBORNE') return;

    const targetHalfWidth = b.id === 'sunless' ? 28 : 22;
    const dx = (b.x - p.x) * p.facing;
    if (dx >= -14 && dx <= totalReach + targetHalfWidth) {
      const isRiposte = isHeavy && b.state === 'STAGGERED';
      const mult = isRiposte ? 2.1 : b.state === 'STAGGERED' ? 1.4 : 1.0;
      const finalDmg = Math.round(frame.damage * mult);

      b.hp = Math.max(0, b.hp - finalDmg);
      b.hitFlashTimer = 0.11;
      b.poiseRegenDelay = 4.5;

      this.stats.hitsLanded += 1;
      if (isHeavy) this.stats.heavyHitsLanded += 1;
      if (isRiposte) this.stats.criticalRipostes += 1;
      this.stats.damageDealt += finalDmg;

      this.lastBossDamage += finalDmg;
      this.lastBossDamageTimer = 1.6;

      this.hitstopTimer = isRiposte ? 0.12 : frame.hitstop;
      this.addShake(isRiposte ? 6.5 : frame.shake, 0.18);
      soundEngine.playHit(isHeavy, isRiposte);

      const impactX = p.x + p.facing * Math.min(Math.abs(b.x - p.x), totalReach * 0.7);
      this.spawnBurst(
        impactX,
        FLOOR_Y - 22,
        isRiposte ? '#f5c451' : b.id === 'sunless' ? '#c98aff' : b.phase === 2 ? '#ff8b42' : '#e6eefc',
        isRiposte ? 22 : isHeavy ? 14 : 8,
        isRiposte ? 150 : 95
      );
      this.spawnCallout(
        b.x + (Math.random() - 0.5) * 14,
        FLOOR_Y - 54,
        isRiposte ? `RIPOSTE ${finalDmg}!` : `${finalDmg}`,
        isRiposte ? '#f5c451' : '#f2ede4',
        isRiposte ? 1.3 : isHeavy ? 1.1 : 0.95
      );

      if (isRiposte) {
        b.state = 'RECOVERY';
        b.stateTimer = 0;
        b.stateDuration = 0.55;
        b.poise = 0;
      } else if (b.state !== 'STAGGERED' && b.state !== 'PHASE_TRANSITION') {
        b.poise += frame.poiseDamage;
        if (b.poise >= b.maxPoise) {
          b.poise = 0;
          b.state = 'STAGGERED';
          b.stateTimer = 0;
          b.stateDuration = this.difficulty === 'NIGHTMARE' ? 1.95 : 2.15;
          b.bladeGleam = 0;
          b.floorCrack = null;
          this.hitstopTimer = 0.1;
          this.addShake(5.5, 0.25);
          soundEngine.playStanceBreak();
          this.spawnBurst(b.x, FLOOR_Y - 24, '#f5c451', 20, 130);
          this.spawnCallout(b.x, FLOOR_Y - 66, 'STANCE BROKEN!', '#f5c451', 1.25);
        }
      }

      if (b.hp <= 0) {
        b.state = 'DEAD';
        b.bladeGleam = 0;
        b.floorCrack = null;
        this.hitstopTimer = 0.15;
        this.addShake(7, 0.4);
        soundEngine.playVictory();
        this.spawnBurst(b.x, FLOOR_Y - 24, '#f5c451', 35, 160);

        if (this.encounter === 'GAUNTLET' && this.gauntletStage === 1) {
          this.gauntletTransitionTimer = 1.9;
          this.showBanner('MALAKOR FELLED · +1 FLASK · SUNLESS APPROACHES', 2.0);
          this.emitHud();
          return;
        }

        this.screen = 'VICTORY';
        this.clearHeldKeys();
        this.emitHud();
        return;
      }

      // Phase 2 trigger at 55% HP (Standard mode)
      if (!b.phaseTransitioned && b.hp <= b.maxHp * 0.55) {
        b.phaseTransitioned = true;
        b.phase = 2;
        b.maxPoise = b.id === 'sunless' ? 100 : 115;
        b.poise = 0;
        b.state = 'PHASE_TRANSITION';
        b.stateTimer = 0;
        b.stateDuration = 1.55;
        b.bladeGleam = 0;
        b.floorCrack = null;
        b.currentPattern = null;
        if (b.id === 'sunless') {
          soundEngine.playHowl();
          this.showBanner('PHASE II · RAVENOUS ABYSS', 2.6);
        } else {
          soundEngine.playPhaseTransition();
          this.showBanner('PHASE II · LORD OF CINDER & ASH', 2.6);
        }
        this.addShake(4.5, 0.9);
      }
    }
  }

  private updateTutorialDummy(dt: number): void {
    const d = this.dummy;
    if (d.hitFlashTimer > 0) d.hitFlashTimer = Math.max(0, d.hitFlashTimer - dt);
    d.facing = this.player.x < d.x ? -1 : 1;

    if (d.state === 'STAGGERED') {
      d.stateTimer += dt;
      if (d.stateTimer >= d.stateDuration) {
        d.state = 'IDLE';
        d.stateTimer = 0;
      }
      return;
    }

    if (this.tutorial.step === 'ATTACKS') return;

    d.stateTimer += dt;
    switch (d.state) {
      case 'IDLE': {
        d.attackTimer -= dt;
        const dist = Math.abs(this.player.x - d.x);
        if (d.attackTimer <= 0 && dist < 115) {
          d.state = 'WINDUP';
          d.stateTimer = 0;
          d.stateDuration = 0.72;
          d.hasHit = false;
          this.currentAttackToken += 1;
          soundEngine.playBossSubtleCue('SCRAPE');
        }
        break;
      }
      case 'WINDUP': {
        if (d.stateTimer >= d.stateDuration) {
          d.state = 'ACTIVE';
          d.stateTimer = 0;
          d.stateDuration = 0.14;
          soundEngine.playSwing(true, 'longsword');
          this.slashArcs.push({
            x: d.x + d.facing * 12,
            y: d.y - 22,
            facing: d.facing,
            kind: 'BOSS_SWEEP',
            life: 0.16,
            maxLife: 0.16,
            reach: 62,
            color: '#f5c451',
            isHeavy: true,
          });
        }
        break;
      }
      case 'ACTIVE': {
        if (!d.hasHit) {
          const dx = (this.player.x - d.x) * d.facing;
          if (dx >= -10 && dx <= 74) {
            const token = `dummy-${this.currentAttackToken}`;
            if (this.player.invulnTimer > 0) {
              if (!this.dodgedAttackIds.has(token)) {
                this.dodgedAttackIds.add(token);
                this.stats.perfectDodges += 1;
                this.spawnCallout(this.player.x, FLOOR_Y - 36, 'DODGED!', '#7cc48c', 0.95);
                if (this.tutorial.step === 'DODGE') {
                  this.tutorial.dodgeSuccess = true;
                  this.tutorial.step = 'WEAPONS';
                  this.showBanner('TRIAL III: TEST WEAPONS [1 / 2 / 3]', 2.6);
                }
              }
            } else {
              d.hasHit = true;
              this.damagePlayer(14, d.facing);
            }
          }
        }
        if (d.stateTimer >= d.stateDuration) {
          d.state = 'RECOVERY';
          d.stateTimer = 0;
          d.stateDuration = 0.9;
        }
        break;
      }
      case 'RECOVERY': {
        if (d.stateTimer >= d.stateDuration) {
          d.state = 'IDLE';
          d.stateTimer = 0;
          d.attackTimer = 2.1;
        }
        break;
      }
    }
  }

  private damagePlayer(amount: number, hitDir: 1 | -1): void {
    const p = this.player;
    if (p.invulnTimer > 0 || this.screen !== 'PLAYING') return;

    p.hp = Math.max(0, p.hp - amount);
    p.hitFlashTimer = 0.16;
    p.invulnTimer = 0.36;
    p.state = 'HITSTUN';
    p.stateTimer = 0;
    p.stateDuration = 0.24;
    p.vx = hitDir * 120;
    p.comboStep = 0;

    this.hitstopTimer = 0.055;
    this.addShake(4.8, 0.22);
    soundEngine.playPlayerHit();
    this.spawnBurst(p.x, FLOOR_Y - 18, '#b8292f', 14, 110);
    this.spawnCallout(p.x, FLOOR_Y - 36, `-${amount}`, '#e24a3b', 1.05);

    if (p.hp <= 0) {
      if (this.encounter === 'TUTORIAL') {
        p.hp = p.maxHp;
        this.spawnCallout(p.x, FLOOR_Y - 46, 'RESTORED', '#f5c451', 1);
      } else {
        soundEngine.playDefeat();
        this.screen = 'DEFEAT';
        this.clearHeldKeys();
        this.emitHud();
      }
    }
  }

  private updateBoss(dt: number): void {
    const b = this.boss;
    const p = this.player;
    const nm = this.difficulty === 'NIGHTMARE';

    if (b.trailHp > b.hp) {
      b.trailHp = Math.max(b.hp, b.trailHp - 180 * dt);
    } else {
      b.trailHp = b.hp;
    }

    if (b.hitFlashTimer > 0) b.hitFlashTimer = Math.max(0, b.hitFlashTimer - dt);
    if (b.bladeGleam > 0) b.bladeGleam = Math.max(0, b.bladeGleam - dt * 5.2);

    if (b.poiseRegenDelay > 0) {
      b.poiseRegenDelay -= dt;
    } else if (b.poise > 0 && b.state !== 'STAGGERED') {
      b.poise = Math.max(0, b.poise - 14 * dt);
    }

    if (b.state === 'DEAD') return;

    b.stateTimer += dt;
    const dist = Math.abs(p.x - b.x);
    const dirToPlayer: 1 | -1 = p.x >= b.x ? 1 : -1;

    switch (b.state) {
      case 'PHASE_TRANSITION': {
        if (Math.random() < 0.65) {
          this.particles.push({
            x: b.x + (Math.random() - 0.5) * 30,
            y: FLOOR_Y - 6,
            vx: (Math.random() - 0.5) * 70,
            vy: -42 - Math.random() * 62,
            size: 2,
            color: b.id === 'sunless' ? '#c98aff' : Math.random() < 0.5 ? '#ff6b3d' : '#f5c451',
            alpha: 1,
            life: 0.6,
            maxLife: 0.6,
            gravity: -15,
          });
        }
        if (b.stateTimer >= b.stateDuration) {
          if (dist < 64) {
            p.x = Math.max(ARENA_LEFT, Math.min(ARENA_RIGHT, p.x - dirToPlayer * 45));
          }
          this.spawnBurst(
            b.x,
            FLOOR_Y - 22,
            b.id === 'sunless' ? '#b37aff' : '#ff6b3d',
            26,
            150
          );
          b.state = 'STALK';
          b.stateTimer = 0;
          b.attackCooldown = 0.45;
        }
        break;
      }

      case 'STAGGERED': {
        if (b.stateTimer >= b.stateDuration) {
          b.state = 'STALK';
          b.stateTimer = 0;
          b.attackCooldown = nm ? 0.36 : 0.45;
        }
        break;
      }

      case 'RETREAT': {
        // Sunless agile back-hop to reset predatory spacing
        b.x -= b.facing * 165 * dt;
        b.y = FLOOR_Y - Math.sin((b.stateTimer / b.stateDuration) * Math.PI) * 18;
        if (b.stateTimer >= b.stateDuration) {
          b.y = FLOOR_Y;
          b.state = 'STALK';
          b.stateTimer = 0;
          b.attackCooldown = nm ? 0.25 : 0.35;
        }
        break;
      }

      case 'IDLE':
      case 'STALK': {
        b.facing = dirToPlayer;
        b.attackCooldown = Math.max(0, b.attackCooldown - dt);

        const stalkSpeed =
          b.id === 'sunless'
            ? nm
              ? 96
              : b.phase === 2
              ? 90
              : 78
            : nm
            ? 84
            : b.phase === 2
            ? 80
            : 66;
        const engageRange = b.id === 'sunless' ? 74 : 64;

        if (dist > engageRange) {
          b.x += dirToPlayer * stalkSpeed * dt;
          b.walkCycle += dt;
          b.state = 'STALK';
        } else {
          b.state = 'IDLE';
        }

        if (b.attackCooldown <= 0) {
          if (b.id === 'sunless') {
            this.chooseSunlessPattern(dist);
          } else {
            this.chooseMalakorPattern(dist);
          }
        }
        break;
      }

      case 'WINDUP': {
        this.updateBossWindup(dt);
        break;
      }

      case 'ACTIVE': {
        this.updateBossActive(dt);
        break;
      }

      case 'AIRBORNE': {
        const totalAir = b.stateDuration;
        if (b.stateTimer < 0.22) {
          b.targetX = Math.max(ARENA_LEFT + 28, Math.min(ARENA_RIGHT - 28, p.x));
        }
        if (b.stateTimer > totalAir - 0.24) {
          b.floorCrack = {
            x: b.targetX,
            radius: 54,
            intensity: (b.stateTimer - (totalAir - 0.24)) / 0.24,
            color: b.id === 'sunless' ? '168, 104, 245' : '255, 108, 48',
          };
        }

        const t = Math.min(1, b.stateTimer / totalAir);
        const arcHeight = b.id === 'sunless' ? 105 : 145;
        b.x = b.x + (b.targetX - b.x) * Math.min(1, dt * 7.5);
        b.y = FLOOR_Y - Math.sin(t * Math.PI) * arcHeight;

        if (b.stateTimer >= totalAir) {
          b.y = FLOOR_Y;
          b.x = b.targetX;
          b.floorCrack = null;
          b.state = 'ACTIVE';
          b.stateTimer = 0;
          b.stateDuration = 0.13;
          b.patternHasHit = false;
          this.currentAttackToken += 1;
          this.addShake(5.5, 0.22);
          soundEngine.playHit(true, false);
          this.spawnBurst(
            b.x,
            FLOOR_Y - 6,
            b.id === 'sunless' ? '#b37aff' : '#ff6b3d',
            22,
            145
          );
          this.slashArcs.push({
            x: b.x,
            y: FLOOR_Y - 6,
            facing: b.facing,
            kind: b.id === 'sunless' ? 'CLAW' : 'SHOCKWAVE',
            life: 0.22,
            maxLife: 0.22,
            reach: b.id === 'sunless' ? 66 : 72,
            color: b.id === 'sunless' ? '#c98aff' : '#ff6b3d',
            isHeavy: true,
          });
        }
        break;
      }

      case 'RECOVERY': {
        b.vx *= Math.pow(0.02, dt);
        b.x += b.vx * dt;
        if (b.stateTimer >= b.stateDuration) {
          b.state = 'STALK';
          b.stateTimer = 0;
          b.currentPattern = null;
          b.attackCooldown = nm ? 0.34 : b.phase === 2 ? 0.40 : 0.52;
        }
        break;
      }
    }

    b.x = Math.max(ARENA_LEFT + 12, Math.min(ARENA_RIGHT - 12, b.x));
  }

  private chooseMalakorPattern(dist: number): void {
    const b = this.boss;
    const nm = this.difficulty === 'NIGHTMARE';
    b.facing = this.player.x >= b.x ? 1 : -1;
    b.patternStep = 0;
    b.patternHasHit = false;
    this.currentAttackToken += 1;

    let pool: BossPatternId[];
    if (nm) {
      if (dist > 125) {
        pool = ['ABYSSAL_BLITZ', 'ECLIPSE_PIERCE', 'METEOR_PLUNGE', 'SEARING_DASH'];
      } else if (dist < 82) {
        pool = ['SOLAR_GUILLOTINE', 'ASHEN_TEMPEST', 'CINDER_CHAIN', 'JUDGMENT_SLAM', 'SWEEP_CLEAVE'];
      } else {
        pool = ['ABYSSAL_BLITZ', 'SOLAR_GUILLOTINE', 'ASHEN_TEMPEST', 'ECLIPSE_PIERCE', 'CINDER_CHAIN'];
      }
    } else if (b.phase === 1) {
      if (dist > 115) {
        pool = ['LUNGING_THRUST', 'LUNGING_THRUST', 'SWEEP_CLEAVE'];
      } else if (dist < 76) {
        pool = ['SWEEP_CLEAVE', 'CROSS_COMBO', 'OVERHEAD_CRUSHER'];
      } else {
        pool = ['CROSS_COMBO', 'LUNGING_THRUST', 'SWEEP_CLEAVE', 'OVERHEAD_CRUSHER'];
      }
    } else {
      if (dist > 125) {
        pool = ['METEOR_PLUNGE', 'SEARING_DASH', 'LUNGING_THRUST'];
      } else if (dist < 82) {
        pool = ['CINDER_CHAIN', 'JUDGMENT_SLAM', 'SWEEP_CLEAVE', 'METEOR_PLUNGE'];
      } else {
        pool = ['CINDER_CHAIN', 'SEARING_DASH', 'METEOR_PLUNGE', 'JUDGMENT_SLAM'];
      }
    }

    const chosen = pool[Math.floor(Math.random() * pool.length)];
    b.currentPattern = chosen;
    b.state = 'WINDUP';
    b.stateTimer = 0;

    switch (chosen) {
      case 'SWEEP_CLEAVE':
        b.stateDuration = nm ? 0.38 : b.phase === 2 ? 0.40 : 0.46;
        soundEngine.playBossSubtleCue('SCRAPE');
        break;
      case 'CROSS_COMBO':
        b.stateDuration = 0.44;
        soundEngine.playBossSubtleCue('SCRAPE');
        break;
      case 'LUNGING_THRUST':
        b.stateDuration = nm ? 0.48 : 0.54;
        soundEngine.playBossSubtleCue('SCRAPE');
        break;
      case 'OVERHEAD_CRUSHER':
        b.stateDuration = 0.66;
        soundEngine.playBossSubtleCue('SCRAPE');
        break;
      case 'CINDER_CHAIN':
        b.stateDuration = nm ? 0.40 : 0.42;
        soundEngine.playBossSubtleCue('EMBER');
        break;
      case 'SEARING_DASH':
        b.stateDuration = nm ? 0.54 : 0.58;
        soundEngine.playBossSubtleCue('EMBER');
        break;
      case 'METEOR_PLUNGE':
        b.stateDuration = nm ? 0.32 : 0.35;
        soundEngine.playBossSubtleCue('LEAP');
        break;
      case 'JUDGMENT_SLAM':
        b.stateDuration = nm ? 0.78 : 0.84;
        soundEngine.playBossSubtleCue('EMBER');
        break;
      case 'ABYSSAL_BLITZ':
        // Standalone dash strike — NEVER chains into a normal swing!
        b.stateDuration = 0.50;
        soundEngine.playBossSubtleCue('EMBER');
        break;
      case 'SOLAR_GUILLOTINE':
        b.stateDuration = 0.40;
        soundEngine.playBossSubtleCue('SCRAPE');
        break;
      case 'ASHEN_TEMPEST':
        b.stateDuration = 0.44;
        soundEngine.playBossSubtleCue('EMBER');
        break;
      case 'ECLIPSE_PIERCE':
        b.stateDuration = 0.56;
        soundEngine.playBossSubtleCue('SCRAPE');
        break;
    }

    b.bladeGleam = 0.65;
  }

  private chooseSunlessPattern(dist: number): void {
    const b = this.boss;
    const nm = this.difficulty === 'NIGHTMARE';
    b.facing = this.player.x >= b.x ? 1 : -1;
    b.patternStep = 0;
    b.patternHasHit = false;
    this.currentAttackToken += 1;

    let pool: BossPatternId[];
    if (nm) {
      if (dist > 125) {
        pool = ['PHANTOM_POUNCE', 'ECLIPSE_LEAP', 'FANG_LUNGE'];
      } else if (dist < 80) {
        pool = ['RAVENOUS_TRIPLE_REND', 'SAVAGE_CROSS_REND', 'TAIL_WHIRL', 'ABYSSAL_HOWL_NOVA'];
      } else {
        pool = ['SAVAGE_CROSS_REND', 'FANG_LUNGE', 'PHANTOM_POUNCE', 'RAVENOUS_TRIPLE_REND'];
      }
    } else if (b.phase === 1) {
      if (dist > 120) {
        pool = ['PROWL_POUNCE', 'FANG_LUNGE'];
      } else if (dist < 76) {
        pool = ['BEAST_CLAW_COMBO', 'TAIL_WHIRL', 'FANG_LUNGE'];
      } else {
        pool = ['BEAST_CLAW_COMBO', 'FANG_LUNGE', 'PROWL_POUNCE'];
      }
    } else {
      if (dist > 120) {
        pool = ['ECLIPSE_LEAP', 'FANG_LUNGE', 'PROWL_POUNCE'];
      } else if (dist < 82) {
        pool = ['RAVENOUS_TRIPLE_REND', 'ABYSSAL_HOWL_NOVA', 'TAIL_WHIRL'];
      } else {
        pool = ['RAVENOUS_TRIPLE_REND', 'ECLIPSE_LEAP', 'FANG_LUNGE', 'ABYSSAL_HOWL_NOVA'];
      }
    }

    const chosen = pool[Math.floor(Math.random() * pool.length)];
    b.currentPattern = chosen;
    b.state = 'WINDUP';
    b.stateTimer = 0;

    switch (chosen) {
      case 'BEAST_CLAW_COMBO':
        b.stateDuration = 0.42;
        soundEngine.playBossSubtleCue('SNARL');
        break;
      case 'FANG_LUNGE':
        // Standalone dash bite — never chains into normal swing!
        b.stateDuration = nm ? 0.46 : 0.50;
        soundEngine.playBossSubtleCue('SNARL');
        break;
      case 'PROWL_POUNCE':
        b.stateDuration = 0.34;
        soundEngine.playBossSubtleCue('LEAP');
        break;
      case 'TAIL_WHIRL':
        b.stateDuration = nm ? 0.42 : 0.48;
        soundEngine.playBossSubtleCue('SCRAPE');
        break;
      case 'RAVENOUS_TRIPLE_REND':
        b.stateDuration = nm ? 0.40 : 0.44;
        soundEngine.playBossSubtleCue('SNARL');
        break;
      case 'ABYSSAL_HOWL_NOVA':
        b.stateDuration = nm ? 0.68 : 0.74;
        soundEngine.playBossSubtleCue('SNARL');
        break;
      case 'ECLIPSE_LEAP':
      case 'PHANTOM_POUNCE':
        b.stateDuration = 0.34;
        soundEngine.playBossSubtleCue('LEAP');
        break;
      case 'SAVAGE_CROSS_REND':
        b.stateDuration = 0.42;
        soundEngine.playBossSubtleCue('SNARL');
        break;
    }

    b.bladeGleam = 0.55;
  }

  private updateBossWindup(dt: number): void {
    const b = this.boss;
    const nm = this.difficulty === 'NIGHTMARE';

    if (
      (b.currentPattern === 'SEARING_DASH' ||
        b.currentPattern === 'ECLIPSE_PIERCE' ||
        b.currentPattern === 'PHANTOM_POUNCE') &&
      b.stateTimer < 0.22
    ) {
      b.x -= b.facing * (b.currentPattern === 'PHANTOM_POUNCE' ? 80 : 45) * dt;
    }

    if (
      (b.currentPattern === 'JUDGMENT_SLAM' ||
        b.currentPattern === 'OVERHEAD_CRUSHER' ||
        b.currentPattern === 'ABYSSAL_HOWL_NOVA') &&
      b.stateTimer > b.stateDuration - 0.24
    ) {
      const progress = (b.stateTimer - (b.stateDuration - 0.24)) / 0.24;
      b.floorCrack = {
        x:
          b.currentPattern === 'JUDGMENT_SLAM' || b.currentPattern === 'ABYSSAL_HOWL_NOVA'
            ? b.x
            : b.x + b.facing * 24,
        radius: b.currentPattern === 'OVERHEAD_CRUSHER' ? 56 : 78,
        intensity: progress,
        color: b.id === 'sunless' ? '168, 104, 245' : '255, 108, 48',
      };
    }

    if (b.stateTimer >= b.stateDuration) {
      b.bladeGleam = 0;

      // Airborne pounces / plunges
      if (
        b.currentPattern === 'METEOR_PLUNGE' ||
        b.currentPattern === 'PROWL_POUNCE' ||
        b.currentPattern === 'ECLIPSE_LEAP' ||
        b.currentPattern === 'PHANTOM_POUNCE' ||
        (b.currentPattern === 'SOLAR_GUILLOTINE' && b.patternStep === 2)
      ) {
        b.state = 'AIRBORNE';
        b.stateTimer = 0;
        b.stateDuration = nm ? 0.52 : 0.58;
        b.targetX = this.player.x;
        b.floorCrack = null;
        soundEngine.playBossSubtleCue('LEAP');
        this.spawnBurst(
          b.x,
          FLOOR_Y - 12,
          b.id === 'sunless' ? '#b37aff' : '#ff8b42',
          12,
          90
        );
        return;
      }

      b.floorCrack = null;
      b.state = 'ACTIVE';
      b.stateTimer = 0;
      b.patternHasHit = false;
      this.currentAttackToken += 1;

      const pat = b.currentPattern;

      // Sunless Active Visuals & Audio
      if (b.id === 'sunless') {
        if (pat === 'FANG_LUNGE') {
          b.stateDuration = 0.20;
          b.vx = b.facing * 500;
          soundEngine.playClawSwipe(true);
          this.slashArcs.push({
            x: b.x + b.facing * 12,
            y: FLOOR_Y - 18,
            facing: b.facing,
            kind: 'BITE',
            life: 0.18,
            maxLife: 0.18,
            reach: 78,
            color: b.phase === 2 ? '#e07aff' : '#d8e0ef',
            isHeavy: true,
          });
        } else if (pat === 'ABYSSAL_HOWL_NOVA') {
          b.stateDuration = 0.16;
          this.addShake(5.5, 0.24);
          soundEngine.playHowl();
          this.spawnBurst(b.x, FLOOR_Y - 18, '#b37aff', 26, 150);
          this.slashArcs.push({
            x: b.x,
            y: FLOOR_Y - 8,
            facing: b.facing,
            kind: 'SHOCKWAVE',
            life: 0.24,
            maxLife: 0.24,
            reach: 86,
            color: '#a868f5',
            isHeavy: true,
          });
        } else if (pat === 'TAIL_WHIRL') {
          b.stateDuration = 0.14;
          soundEngine.playClawSwipe(false);
          this.slashArcs.push({
            x: b.x,
            y: FLOOR_Y - 18,
            facing: b.facing,
            kind: 'SHOCKWAVE',
            life: 0.18,
            maxLife: 0.18,
            reach: 72,
            color: b.phase === 2 ? '#c98aff' : '#9aa4b8',
            isHeavy: false,
          });
        } else {
          // Claw swipes
          b.stateDuration = 0.12;
          b.vx = b.facing * 125;
          soundEngine.playClawSwipe(b.patternStep === 2);
          this.slashArcs.push({
            x: b.x + b.facing * 16,
            y: FLOOR_Y - 20,
            facing: b.facing,
            kind: 'CLAW',
            life: 0.16,
            maxLife: 0.16,
            reach: 68,
            color: b.phase === 2 ? '#e07aff' : '#d8e0ef',
            isHeavy: b.patternStep === 2,
          });
        }
        return;
      }

      // Malakor Active Visuals & Audio
      if (pat === 'LUNGING_THRUST' || pat === 'ECLIPSE_PIERCE') {
        b.stateDuration = pat === 'ECLIPSE_PIERCE' ? 0.21 : 0.19;
        b.vx = b.facing * (pat === 'ECLIPSE_PIERCE' ? 620 : 520);
        soundEngine.playSwing(true, 'spear');
        this.slashArcs.push({
          x: b.x + b.facing * 12,
          y: FLOOR_Y - 24,
          facing: b.facing,
          kind: 'SPEAR',
          life: 0.18,
          maxLife: 0.18,
          reach: pat === 'ECLIPSE_PIERCE' ? 104 : 94,
          color: b.phase === 2 ? '#ff6b3d' : '#e4ecfa',
          isHeavy: true,
        });
      } else if (pat === 'SEARING_DASH' || pat === 'ABYSSAL_BLITZ') {
        b.stateDuration = 0.21;
        b.vx = b.facing * 590;
        soundEngine.playSwing(true, 'longsword');
        this.slashArcs.push({
          x: b.x + b.facing * 14,
          y: FLOOR_Y - 24,
          facing: b.facing,
          kind: 'BOSS_SWEEP',
          life: 0.19,
          maxLife: 0.19,
          reach: 90,
          color: '#ff5733',
          isHeavy: true,
        });
      } else if (
        pat === 'OVERHEAD_CRUSHER' ||
        pat === 'JUDGMENT_SLAM' ||
        (pat === 'CINDER_CHAIN' && b.patternStep === 2)
      ) {
        b.stateDuration = 0.13;
        b.vx = b.facing * 70;
        this.addShake(pat === 'JUDGMENT_SLAM' ? 6 : 4, 0.2);
        soundEngine.playHit(true, false);
        const radius = pat === 'JUDGMENT_SLAM' ? 82 : 66;
        this.spawnBurst(
          b.x + b.facing * 18,
          FLOOR_Y - 6,
          b.phase === 2 ? '#ff6b3d' : '#d99b38',
          18,
          130
        );
        this.slashArcs.push({
          x: pat === 'JUDGMENT_SLAM' ? b.x : b.x + b.facing * 24,
          y: FLOOR_Y - 8,
          facing: b.facing,
          kind: 'SHOCKWAVE',
          life: 0.22,
          maxLife: 0.22,
          reach: radius,
          color: b.phase === 2 ? '#ff6b3d' : '#f5c451',
          isHeavy: true,
        });
      } else if (pat === 'ASHEN_TEMPEST') {
        b.stateDuration = 0.13;
        b.vx = b.facing * 155;
        soundEngine.playSwing(true, 'longsword');
        this.slashArcs.push({
          x: b.x + b.facing * 10,
          y: FLOOR_Y - 24,
          facing: b.facing,
          kind: 'BOSS_SWEEP',
          life: 0.17,
          maxLife: 0.17,
          reach: 82,
          color: '#ff7c43',
          isHeavy: true,
        });
      } else {
        b.stateDuration = 0.11;
        b.vx = b.facing * 95;
        soundEngine.playSwing(false, 'longsword');
        this.slashArcs.push({
          x: b.x + b.facing * 12,
          y: FLOOR_Y - 25,
          facing: b.facing,
          kind: 'BOSS_SWEEP',
          life: 0.15,
          maxLife: 0.15,
          reach: 78,
          color: b.phase === 2 ? '#ff7c43' : '#cfd7e6',
          isHeavy: false,
        });
      }
    }
  }

  private updateBossActive(dt: number): void {
    const b = this.boss;
    const pat = b.currentPattern;
    const nm = this.difficulty === 'NIGHTMARE';

    b.x += b.vx * dt;
    b.vx *= Math.pow(0.08, dt);

    if (
      (pat === 'SEARING_DASH' ||
        pat === 'ABYSSAL_BLITZ' ||
        pat === 'ECLIPSE_PIERCE' ||
        pat === 'FANG_LUNGE') &&
      Math.random() < 0.7
    ) {
      this.particles.push({
        x: b.x,
        y: FLOOR_Y - 8,
        vx: -b.facing * 45,
        vy: -28,
        size: 2,
        color: b.id === 'sunless' ? '#c98aff' : '#ff5733',
        alpha: 0.9,
        life: 0.35,
        maxLife: 0.35,
        gravity: 30,
      });
    }

    if (!b.patternHasHit) {
      let hit = false;
      let dmg = nm ? 26 : 24;

      if (pat === 'JUDGMENT_SLAM' || pat === 'ABYSSAL_HOWL_NOVA') {
        hit = Math.abs(this.player.x - b.x) <= 84;
        dmg = nm ? 38 : 34;
      } else if (
        pat === 'METEOR_PLUNGE' ||
        pat === 'PROWL_POUNCE' ||
        pat === 'ECLIPSE_LEAP' ||
        pat === 'PHANTOM_POUNCE' ||
        (pat === 'SOLAR_GUILLOTINE' && b.patternStep === 2)
      ) {
        hit = Math.abs(this.player.x - b.x) <= 68;
        dmg = nm ? 36 : 32;
      } else if (pat === 'TAIL_WHIRL') {
        hit = Math.abs(this.player.x - b.x) <= 76;
        dmg = nm ? 25 : 22;
      } else if (pat === 'OVERHEAD_CRUSHER' || (pat === 'CINDER_CHAIN' && b.patternStep === 2)) {
        const dx = (this.player.x - b.x) * b.facing;
        hit = dx >= -26 && dx <= 82;
        dmg = nm ? 34 : 32;
      } else if (
        pat === 'LUNGING_THRUST' ||
        pat === 'SEARING_DASH' ||
        pat === 'ABYSSAL_BLITZ' ||
        pat === 'ECLIPSE_PIERCE' ||
        pat === 'FANG_LUNGE'
      ) {
        const dx = (this.player.x - b.x) * b.facing;
        hit = dx >= -18 && dx <= 92;
        dmg = pat === 'ECLIPSE_PIERCE' ? 32 : 28;
      } else if (pat === 'ASHEN_TEMPEST') {
        hit = Math.abs(this.player.x - b.x) <= 80;
        dmg = 25;
      } else {
        const dx = (this.player.x - b.x) * b.facing;
        hit = dx >= -16 && dx <= 80;
        dmg = nm ? 24 : 22;
      }

      if (hit) {
        const token = `boss-${this.currentAttackToken}`;
        if (this.player.invulnTimer > 0) {
          if (!this.dodgedAttackIds.has(token)) {
            this.dodgedAttackIds.add(token);
            this.stats.perfectDodges += 1;
            this.spawnCallout(this.player.x, FLOOR_Y - 36, 'EVADED', '#7cc48c', 0.9);
          }
        } else {
          b.patternHasHit = true;
          this.damagePlayer(dmg, b.facing);
        }
      }
    }

    if (b.stateTimer >= b.stateDuration) {
      // IMPORTANT: Dash attacks (LUNGING_THRUST, SEARING_DASH, ABYSSAL_BLITZ, ECLIPSE_PIERCE, FANG_LUNGE)
      // NEVER chain into a normal swing or second dash — they always enter Recovery directly!

      if (pat === 'CROSS_COMBO' && b.patternStep === 0) {
        b.patternStep = 1;
        b.facing = this.player.x >= b.x ? 1 : -1;
        b.state = 'WINDUP';
        b.stateTimer = 0;
        b.stateDuration = 0.30;
        b.bladeGleam = 0.55;
        soundEngine.playBossSubtleCue('SCRAPE');
        return;
      }

      if (pat === 'CINDER_CHAIN' && b.patternStep < 2) {
        b.patternStep += 1;
        b.facing = this.player.x >= b.x ? 1 : -1;
        b.state = 'WINDUP';
        b.stateTimer = 0;
        b.stateDuration = b.patternStep === 1 ? 0.28 : 0.52;
        b.bladeGleam = 0.6;
        soundEngine.playBossSubtleCue('EMBER');
        return;
      }

      if (pat === 'ASHEN_TEMPEST' && b.patternStep < 1) {
        b.patternStep += 1;
        b.facing = this.player.x >= b.x ? 1 : -1;
        b.state = 'WINDUP';
        b.stateTimer = 0;
        b.stateDuration = 0.24;
        soundEngine.playBossSubtleCue('SCRAPE');
        return;
      }

      if (pat === 'SOLAR_GUILLOTINE' && b.patternStep < 2) {
        b.patternStep += 1;
        b.facing = this.player.x >= b.x ? 1 : -1;
        b.state = 'WINDUP';
        b.stateTimer = 0;
        b.stateDuration = b.patternStep === 1 ? 0.26 : 0.28;
        soundEngine.playBossSubtleCue(b.patternStep === 2 ? 'LEAP' : 'SCRAPE');
        return;
      }

      // Sunless combo chains (Claw swipes only, never dash-to-swing)
      if ((pat === 'BEAST_CLAW_COMBO' || pat === 'SAVAGE_CROSS_REND') && b.patternStep === 0) {
        b.patternStep = 1;
        b.facing = this.player.x >= b.x ? 1 : -1;
        b.state = 'WINDUP';
        b.stateTimer = 0;
        b.stateDuration = pat === 'SAVAGE_CROSS_REND' ? 0.30 : 0.28;
        b.bladeGleam = 0.5;
        soundEngine.playBossSubtleCue('SNARL');
        return;
      }

      if (pat === 'RAVENOUS_TRIPLE_REND' && b.patternStep < 2) {
        b.patternStep += 1;
        b.facing = this.player.x >= b.x ? 1 : -1;
        b.state = 'WINDUP';
        b.stateTimer = 0;
        b.stateDuration = b.patternStep === 1 ? 0.26 : 0.44;
        soundEngine.playBossSubtleCue('SNARL');
        return;
      }

      // Sunless occasionally performs an agile back-hop after finishing a close claw combo
      if (
        b.id === 'sunless' &&
        (pat === 'BEAST_CLAW_COMBO' || pat === 'RAVENOUS_TRIPLE_REND') &&
        Math.random() < 0.45
      ) {
        b.state = 'RETREAT';
        b.stateTimer = 0;
        b.stateDuration = 0.26;
        b.currentPattern = null;
        return;
      }

      b.state = 'RECOVERY';
      b.stateTimer = 0;
      const baseRec =
        pat === 'OVERHEAD_CRUSHER' ||
        pat === 'METEOR_PLUNGE' ||
        pat === 'JUDGMENT_SLAM' ||
        pat === 'ABYSSAL_HOWL_NOVA'
          ? 0.78
          : pat === 'LUNGING_THRUST' ||
            pat === 'SEARING_DASH' ||
            pat === 'ABYSSAL_BLITZ' ||
            pat === 'ECLIPSE_PIERCE' ||
            pat === 'FANG_LUNGE'
          ? 0.72
          : 0.60;
      b.stateDuration = nm ? baseRec * 0.88 : baseRec;
    }
  }

  private render(): void {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    ctx.save();
    ctx.scale(RENDER_SCALE, RENDER_SCALE);
    if (this.shakeTimer > 0 && this.shakeIntensity > 0) {
      const decay = Math.min(1, this.shakeTimer * 5);
      const sx = (Math.random() - 0.5) * 2 * this.shakeIntensity * decay;
      const sy = (Math.random() - 0.5) * 2 * this.shakeIntensity * decay;
      ctx.translate(Math.round(sx * 2) / 2, Math.round(sy * 2) / 2);
    }

    renderArenaOverlay(
      ctx,
      this.elapsedTime,
      this.encounter,
      this.phase2VisualBlend,
      this.difficulty
    );

    if (this.screen === 'TITLE') {
      renderBoss(ctx, this.boss, this.elapsedTime, this.difficulty);
      renderPlayer(ctx, this.player, this.elapsedTime);
      renderParticles(ctx, this.particles);
      ctx.restore();
      return;
    }

    if (this.encounter !== 'TUTORIAL' && this.boss.floorCrack) {
      renderFloorCrack(ctx, this.boss.floorCrack);
    }

    if (this.encounter === 'TUTORIAL') {
      renderTrainingDummy(ctx, this.dummy, this.elapsedTime);
    } else if (this.gauntletTransitionTimer <= 0 || this.boss.state === 'DEAD') {
      renderBoss(ctx, this.boss, this.elapsedTime, this.difficulty);
    }

    renderPlayer(ctx, this.player, this.elapsedTime);
    renderSlashArcs(ctx, this.slashArcs);
    renderParticles(ctx, this.particles);
    renderCallouts(ctx, this.callouts);

    ctx.restore();
  }

  private emitHud(): void {
    const useEclipseBackdrop =
      this.difficulty === 'NIGHTMARE' ||
      (this.encounter !== 'TUTORIAL' && (this.boss.phase === 2 || this.boss.id === 'sunless'));

    this.onHudUpdate({
      screen: this.screen,
      encounter: this.encounter,
      difficulty: this.difficulty,
      gauntletStage: this.gauntletStage,
      playerHp: Math.ceil(this.player.hp),
      playerMaxHp: this.player.maxHp,
      playerTrailHp: this.player.trailHp,
      playerStamina: this.player.stamina,
      playerMaxStamina: this.player.maxStamina,
      playerExhausted: this.player.exhaustedTimer > 0,
      flasks: this.player.flasks,
      maxFlasks: this.player.maxFlasks,
      weaponId: this.player.weaponId,
      bossActive: this.encounter !== 'TUTORIAL' && this.screen !== 'TITLE',
      bossId: this.boss.id,
      bossName: this.boss.name,
      bossSubtitle: this.boss.subtitle,
      bossHp: Math.ceil(this.boss.hp),
      bossMaxHp: this.boss.maxHp,
      bossTrailHp: this.boss.trailHp,
      bossPhase: this.boss.phase,
      bossStaggered: this.boss.state === 'STAGGERED',
      useEclipseBackdrop,
      lastBossDamage: this.lastBossDamage,
      lastBossDamageTimer: this.lastBossDamageTimer,
      tutorial: {
        ...this.tutorial,
        weaponsTried: [...this.tutorial.weaponsTried],
      },
      calloutBanner: this.calloutBanner,
      stats: { ...this.stats },
    });
  }
}

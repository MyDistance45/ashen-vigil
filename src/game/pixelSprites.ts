import {
  BossEntity,
  DifficultyMode,
  EncounterMode,
  FloatingCallout,
  Particle,
  PlayerEntity,
  SlashArc,
  TrainingDummyEntity,
} from './types';

export const VIRTUAL_WIDTH = 480;
export const VIRTUAL_HEIGHT = 270;
export const RENDER_SCALE = 2; // 960 x 540 crisp Blasphemous-density pixel grid over 480 x 270 combat space
export const FLOOR_Y = 218;
export const ARENA_LEFT = 32;
export const ARENA_RIGHT = 448;

const P = 0.5; // 1 physical pixel in 960x540 space

/** Snap a coordinate to the 960x540 integer pixel grid */
function snap(v: number): number {
  return Math.round(v * 2) * 0.5;
}

/** Crisp integer-pixel rectangle */
function pxRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string
): void {
  ctx.fillStyle = color;
  ctx.fillRect(snap(x), snap(y), Math.max(P, snap(w)), Math.max(P, snap(h)));
}

/** Crisp pixel-rasterized disc / ellipse with optional 1px dark outline and top rim highlight */
function pxEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  fill: string,
  outline?: string,
  highlight?: string
): void {
  const scx = snap(cx);
  const scy = snap(cy);
  const steps = Math.max(2, Math.round(ry * 2));

  if (outline) {
    ctx.fillStyle = outline;
    for (let i = -steps - 1; i <= steps + 1; i++) {
      const dy = i * P;
      const ny = dy / (ry + P);
      if (Math.abs(ny) > 1) continue;
      const halfW = snap(Math.sqrt(Math.max(0, 1 - ny * ny)) * (rx + P));
      if (halfW > 0) {
        ctx.fillRect(scx - halfW, scy + dy, halfW * 2, P);
      }
    }
  }

  ctx.fillStyle = fill;
  for (let i = -steps; i <= steps; i++) {
    const dy = i * P;
    const ny = dy / Math.max(P, ry);
    if (Math.abs(ny) > 1) continue;
    const halfW = snap(Math.sqrt(Math.max(0, 1 - ny * ny)) * rx);
    if (halfW > 0) {
      ctx.fillRect(scx - halfW, scy + dy, halfW * 2, P);
    }
  }

  if (highlight && ry >= 1.5 && rx >= 1.5) {
    ctx.fillStyle = highlight;
    ctx.fillRect(scx - snap(rx * 0.45), scy - snap(ry * 0.65), Math.max(P, snap(rx * 0.7)), P);
  }
}

/**
 * Rasterize a stepped pixel-art tapered limb or blade segment between (x1, y1) and (x2, y2).
 * Renders 1px dark ink outline + midtone fill + specular edge highlight without anti-aliasing blur.
 */
function pxSegment(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  r1: number,
  r2: number,
  fill: string,
  outline = '#0b0d13',
  highlight?: string
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  const steps = Math.max(1, Math.ceil(len * 2.2));

  if (outline) {
    ctx.fillStyle = outline;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const cx = snap(x1 + dx * t);
      const cy = snap(y1 + dy * t);
      const r = r1 + (r2 - r1) * t + P;
      const pr = Math.max(P, snap(r));
      ctx.fillRect(cx - pr, cy - pr, pr * 2, pr * 2);
    }
  }

  ctx.fillStyle = fill;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const cx = snap(x1 + dx * t);
    const cy = snap(y1 + dy * t);
    const r = r1 + (r2 - r1) * t;
    const pr = Math.max(P, snap(r));
    ctx.fillRect(cx - pr, cy - pr, pr * 2, pr * 2);
  }

  if (highlight) {
    ctx.fillStyle = highlight;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const cx = snap(x1 + dx * t);
      const cy = snap(y1 + dy * t);
      const r = r1 + (r2 - r1) * t;
      if (r >= 0.9) {
        const pr = Math.max(P, snap(r * 0.45));
        ctx.fillRect(cx - pr, cy - snap(r * 0.7), pr * 2, P);
      }
    }
  }
}

/**
 * Analytic 2-bone Inverse Kinematics solver for articulated arms & legs.
 * Returns the elbow/knee joint position given shoulder, target hand/foot, segment lengths, and bend side.
 */
function solveTwoBone(
  sx: number,
  sy: number,
  tx: number,
  ty: number,
  L1: number,
  L2: number,
  bendSign: 1 | -1
): { jx: number; jy: number } {
  const dx = tx - sx;
  const dy = ty - sy;
  const rawDist = Math.hypot(dx, dy) || 0.001;
  const maxReach = (L1 + L2) * 0.985;
  const minReach = Math.abs(L1 - L2) + 0.4;
  const dist = Math.max(minReach, Math.min(maxReach, rawDist));

  const cosAngle = Math.max(
    -1,
    Math.min(1, (L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist))
  );
  const baseAngle = Math.atan2(dy, dx);
  const jointAngle = baseAngle + bendSign * Math.acos(cosAngle);

  return {
    jx: sx + Math.cos(jointAngle) * L1,
    jy: sy + Math.sin(jointAngle) * L1,
  };
}

interface ArmPalette {
  upper: string;
  forearm: string;
  highlight?: string;
  gauntlet: string;
  outline: string;
  pauldron?: string;
}

/**
 * Render a full articulated pixel arm: optional shoulder pauldron -> upper arm ->
 * plated elbow couter -> tapered vambrace forearm -> articulated gauntlet fist.
 */
function drawArticulatedArm(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  hx: number,
  hy: number,
  L1: number,
  L2: number,
  bendSign: 1 | -1,
  upperR: number,
  wristR: number,
  pal: ArmPalette,
  pauldronRx = 0,
  pauldronRy = 0
): void {
  const { jx, jy } = solveTwoBone(sx, sy, hx, hy, L1, L2, bendSign);

  // Upper arm (bicep/mail)
  pxSegment(ctx, sx, sy, jx, jy, upperR, upperR * 0.85, pal.upper, pal.outline);
  // Elbow couter guard
  pxEllipse(ctx, jx, jy, upperR * 0.92, upperR * 0.92, pal.forearm, pal.outline, pal.highlight);
  // Forearm / vambrace
  pxSegment(ctx, jx, jy, hx, hy, upperR * 0.88, wristR, pal.forearm, pal.outline, pal.highlight);
  // Gauntlet fist
  pxEllipse(
    ctx,
    hx,
    hy,
    wristR * 1.25,
    wristR * 1.15,
    pal.gauntlet,
    pal.outline,
    pal.highlight
  );

  // Shoulder pauldron cap if specified
  if (pauldronRx > 0 && pal.pauldron) {
    pxEllipse(
      ctx,
      sx,
      sy - 0.5,
      pauldronRx,
      pauldronRy,
      pal.pauldron,
      pal.outline,
      pal.highlight
    );
  }
}

/** Draw a stepped gothic tattered cloak/cape with pixel notches */
function drawTatteredCloak(
  ctx: CanvasRenderingContext2D,
  topX: number,
  topY: number,
  botX: number,
  botY: number,
  widthTop: number,
  widthBot: number,
  f: 1 | -1,
  sway: number,
  darkCol: string,
  midCol: string,
  rimCol: string,
  outline = '#0b0d13'
): void {
  const rows = Math.max(4, Math.round((botY - topY) * 2));
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    const curve = t * t * sway;
    const y = snap(topY + (botY - topY) * t);
    const cx = snap(topX + (botX - topX) * t + curve);
    const w = widthTop + (widthBot - widthTop) * t;
    // Ragged bottom hem notches in bottom 20%
    let edgeOffset = 0;
    if (t > 0.82) {
      const notch = Math.sin(i * 1.9) * 1.5;
      edgeOffset = notch;
    }
    const left = snap(cx - w * 0.5 - (f > 0 ? w * 0.25 : 0) + edgeOffset);
    const span = Math.max(1, snap(w));

    ctx.fillStyle = outline;
    ctx.fillRect(left - P, y, span + P * 2, P);
    ctx.fillStyle = t < 0.45 ? midCol : darkCol;
    ctx.fillRect(left, y, span, P);
    if (t < 0.65 && i % 2 === 0) {
      ctx.fillStyle = rimCol;
      ctx.fillRect(f > 0 ? left + span - P * 2 : left + P, y, P, P);
    }
  }
}

export function renderArenaOverlay(
  ctx: CanvasRenderingContext2D,
  time: number,
  encounter: EncounterMode,
  phase2Intensity: number,
  difficulty: DifficultyMode
): void {
  const isNightmare = difficulty === 'NIGHTMARE' && encounter !== 'TUTORIAL';
  const emberLevel = isNightmare ? Math.max(0.85, phase2Intensity) : phase2Intensity;
  const isSunless = encounter === 'SUNLESS';

  // Ground ambient contact plane blending smoothly into the illustrated sanctuary floor
  const floorGrad = ctx.createLinearGradient(0, FLOOR_Y - 10, 0, VIRTUAL_HEIGHT);
  floorGrad.addColorStop(0, 'rgba(6, 7, 11, 0)');
  floorGrad.addColorStop(0.22, 'rgba(9, 10, 16, 0.52)');
  floorGrad.addColorStop(0.65, 'rgba(7, 8, 13, 0.86)');
  floorGrad.addColorStop(1, 'rgba(5, 6, 10, 0.96)');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, FLOOR_Y - 10, VIRTUAL_WIDTH, VIRTUAL_HEIGHT - (FLOOR_Y - 10));

  // Subtle floor horizon edge & ash flagstone joints
  ctx.fillStyle = isSunless && emberLevel > 0.4
    ? 'rgba(155, 110, 235, 0.16)'
    : emberLevel > 0.5
    ? 'rgba(235, 118, 62, 0.18)'
    : 'rgba(182, 200, 232, 0.12)';
  ctx.fillRect(ARENA_LEFT - 10, FLOOR_Y, ARENA_RIGHT - ARENA_LEFT + 20, P);

  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  for (let fx = 36; fx < VIRTUAL_WIDTH - 24; fx += 34) {
    ctx.fillRect(snap(fx), FLOOR_Y + 3, P, 8);
    ctx.fillRect(snap(fx + 17), FLOOR_Y + 14, P, 10);
  }

  // Tutorial fog gate at right edge
  if (encounter === 'TUTORIAL') {
    const fx = 428;
    const auraGrad = ctx.createRadialGradient(fx, FLOOR_Y - 24, 4, fx, FLOOR_Y - 24, 34);
    auraGrad.addColorStop(0, 'rgba(245, 196, 81, 0.42)');
    auraGrad.addColorStop(0.6, 'rgba(217, 155, 56, 0.16)');
    auraGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = auraGrad;
    ctx.fillRect(fx - 34, FLOOR_Y - 62, 68, 66);

    for (let i = 0; i < 6; i++) {
      const yOff = (i * 8 + time * 16) % 44;
      const wave = Math.sin(time * 3 + i) * 3;
      pxEllipse(ctx, fx + wave, FLOOR_Y - yOff - 2, 7, 3, 'rgba(255, 240, 195, 0.28)');
    }
  }

  // Low drifting mist bands along the stone floor
  for (let m = 0; m < 5; m++) {
    const mx = ((m * 112 + time * 10) % (VIRTUAL_WIDTH + 96)) - 48;
    const mistGrad = ctx.createRadialGradient(mx, FLOOR_Y - 2, 2, mx, FLOOR_Y - 2, 42);
    if (isSunless && emberLevel > 0.4) {
      mistGrad.addColorStop(0, 'rgba(145, 100, 220, 0.08)');
    } else if (emberLevel > 0.5) {
      mistGrad.addColorStop(0, 'rgba(205, 90, 52, 0.075)');
    } else {
      mistGrad.addColorStop(0, 'rgba(175, 195, 230, 0.06)');
    }
    mistGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = mistGrad;
    ctx.fillRect(mx - 44, FLOOR_Y - 12, 88, 18);
  }
}

export function renderFloorCrack(
  ctx: CanvasRenderingContext2D,
  crack: NonNullable<BossEntity['floorCrack']>
): void {
  const r = crack.radius;
  const a = Math.min(0.88, crack.intensity);
  const baseCol = crack.color ?? '255, 108, 48';
  const grad = ctx.createRadialGradient(crack.x, FLOOR_Y, 2, crack.x, FLOOR_Y, r);
  grad.addColorStop(0, `rgba(255, 235, 185, ${(a * 0.58).toFixed(2)})`);
  grad.addColorStop(0.55, `rgba(${baseCol}, ${(a * 0.36).toFixed(2)})`);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(snap(crack.x - r), FLOOR_Y - 5, r * 2, 11);

  // Pixel fissure lines radiating from impact center
  ctx.fillStyle = `rgba(255, 225, 165, ${(a * 0.85).toFixed(2)})`;
  for (let i = -3; i <= 3; i++) {
    const span = Math.abs(i) === 0 ? r * 0.55 : r * 0.32;
    pxRect(ctx, crack.x + i * 7 - span * 0.5, FLOOR_Y + Math.abs(i) * 0.5, span, P, `rgba(${baseCol}, ${a.toFixed(2)})`);
  }
}

// Blasphemous-Style Pixel Training Automaton (~84px tall in 960x540) with Dual Articulated Arms
export function renderTrainingDummy(
  ctx: CanvasRenderingContext2D,
  dummy: TrainingDummyEntity,
  time: number
): void {
  const x = snap(dummy.x);
  const y = snap(dummy.y);
  const f = dummy.facing;
  const flash = dummy.hitFlashTimer > 0;

  pxEllipse(ctx, x, y, 13, 2.5, 'rgba(0,0,0,0.52)');

  const ironDark = flash ? '#ffffff' : '#242936';
  const ironMid = flash ? '#ffffff' : '#4a5368';
  const ironHi = flash ? '#ffffff' : '#8e9cb8';
  const brass = flash ? '#ffffff' : '#b8944a';
  const outline = flash ? '#ffffff' : '#0b0d13';

  const backArmPal: ArmPalette = {
    upper: ironDark,
    forearm: ironDark,
    highlight: ironMid,
    gauntlet: ironMid,
    outline,
    pauldron: brass,
  };
  const frontArmPal: ArmPalette = {
    upper: ironMid,
    forearm: ironMid,
    highlight: ironHi,
    gauntlet: brass,
    outline,
    pauldron: brass,
  };

  if (dummy.state === 'STAGGERED') {
    // Kneeling staggered automaton with both arms braced down
    pxSegment(ctx, x - 5, y - 10, x - 8, y - 1, 2.5, 2.0, ironDark, outline);
    pxSegment(ctx, x + 5, y - 10, x + 7, y - 1, 2.5, 2.0, ironMid, outline, ironHi);
    pxEllipse(ctx, x, y - 16, 8.5, 7, ironMid, outline, ironHi);
    pxEllipse(ctx, x + f * 3, y - 25, 5, 5.5, ironMid, outline, ironHi);
    drawArticulatedArm(ctx, x - f * 4, y - 20, x + f * 4, y - 9, 6.5, 6.5, -f as 1 | -1, 1.8, 1.4, backArmPal, 3.2, 2.5);
    drawArticulatedArm(ctx, x + f * 4, y - 20, x + f * 6, y - 8, 6.5, 6.5, -f as 1 | -1, 1.9, 1.5, frontArmPal, 3.5, 2.6);

    // Stagger halo ring
    ctx.fillStyle = '#f5c451';
    const r = 16 + Math.sin(time * 10) * 1.5;
    for (let a = 0; a < 16; a++) {
      const ang = (a / 16) * Math.PI * 2 + time * 3;
      pxRect(ctx, x + Math.cos(ang) * r, y - 18 + Math.sin(ang) * r * 0.45, 1, 1, '#f5c451');
    }
    return;
  }

  // Articulated legs (thigh + knee + shin + iron sabatons)
  pxSegment(ctx, x - 4.5, y - 14, x - 5.5, y - 7, 2.4, 1.9, ironDark, outline);
  pxSegment(ctx, x - 5.5, y - 7, x - 5.5, y - 1, 1.9, 1.6, ironDark, outline);
  pxSegment(ctx, x + 4.5, y - 14, x + 5.5, y - 7, 2.4, 1.9, ironMid, outline, ironHi);
  pxSegment(ctx, x + 5.5, y - 7, x + 5.5, y - 1, 1.9, 1.6, ironMid, outline, ironHi);
  pxEllipse(ctx, x - 5.5 + f, y - 1, 2.6, 1.1, ironDark, outline);
  pxEllipse(ctx, x + 5.5 + f, y - 1, 2.6, 1.1, ironMid, outline, ironHi);

  // Riveted iron torso + brass chest bands
  pxEllipse(ctx, x, y - 22, 8.2, 9, ironMid, outline, ironHi);
  pxRect(ctx, x - 6, y - 24, 12, 1.5, brass);
  pxRect(ctx, x - 5, y - 17, 10, 1.5, brass);
  pxRect(ctx, x - 2, y - 29, 4, 12, ironDark);

  // Automaton iron helm + visor eye slit
  const headY = y - 34.5;
  pxEllipse(ctx, x + f * 0.5, headY, 5.2, 5.5, ironMid, outline, ironHi);
  pxRect(ctx, x + (f > 0 ? 1 : -4.5), headY - 1, 3.5, 1.5, dummy.state === 'WINDUP' ? '#ff613d' : '#f5c451');

  // Halberd pose & two-handed grip positions
  let bladeAngle = f * 0.2;
  let frontHandX = x + f * 7.5;
  let frontHandY = y - 22;
  let backHandX = x + f * 4.5;
  let backHandY = y - 17;

  if (dummy.state === 'WINDUP') {
    bladeAngle = -f * 1.15;
    frontHandX = x - f * 2;
    frontHandY = y - 31;
    backHandX = x - f * 5.5;
    backHandY = y - 27;
  } else if (dummy.state === 'ACTIVE') {
    bladeAngle = f * 1.32;
    frontHandX = x + f * 12;
    frontHandY = y - 21;
    backHandX = x + f * 7;
    backHandY = y - 22;
  } else if (dummy.state === 'RECOVERY') {
    bladeAngle = f * 1.48;
    frontHandX = x + f * 9.5;
    frontHandY = y - 15;
    backHandX = x + f * 5;
    backHandY = y - 17;
  }

  // Back arm reaches to rear grip
  drawArticulatedArm(
    ctx,
    x - f * 5,
    y - 28,
    backHandX,
    backHandY,
    6.8,
    6.8,
    -f as 1 | -1,
    1.8,
    1.4,
    backArmPal,
    3.5,
    2.5
  );

  // Practice Halberd anchored cleanly in both hands
  const dirX = Math.sin(bladeAngle);
  const dirY = -Math.cos(bladeAngle);
  const shaftStartX = backHandX - dirX * 4;
  const shaftStartY = backHandY - dirY * 4;
  const shaftEndX = frontHandX + dirX * 22;
  const shaftEndY = frontHandY + dirY * 22;

  pxSegment(ctx, shaftStartX, shaftStartY, shaftEndX, shaftEndY, 1.0, 0.9, flash ? '#ffffff' : '#6c4d32', outline);
  // Halberd axe blade & spear spike
  const bladeBaseX = frontHandX + dirX * 16;
  const bladeBaseY = frontHandY + dirY * 16;
  const tipX = frontHandX + dirX * 28;
  const tipY = frontHandY + dirY * 28;
  pxSegment(ctx, bladeBaseX, bladeBaseY, tipX, tipY, 1.4, 0.5, flash ? '#ffffff' : '#d2dcf0', outline, '#ffffff');
  const perpX = -dirY * f;
  const perpY = dirX * f;
  pxSegment(
    ctx,
    bladeBaseX + dirX * 2,
    bladeBaseY + dirY * 2,
    bladeBaseX + perpX * 6 + dirX * 4,
    bladeBaseY + perpY * 6 + dirY * 4,
    2.5,
    1.0,
    flash ? '#ffffff' : '#a9b5cc',
    outline,
    '#ffffff'
  );

  // Front arm reaches to lead grip
  drawArticulatedArm(
    ctx,
    x + f * 5.5,
    y - 28,
    frontHandX,
    frontHandY,
    6.8,
    6.8,
    -f as 1 | -1,
    2.0,
    1.5,
    frontArmPal,
    3.8,
    2.7
  );

  if (dummy.state === 'WINDUP') {
    const gx = snap(x - f * 9);
    const gy = snap(y - 42);
    const pulse = snap(2.5 + Math.sin(time * 28) * 1.2);
    pxRect(ctx, gx - pulse, gy, pulse * 2, P, '#f5c451');
    pxRect(ctx, gx, gy - pulse, P, pulse * 2, '#f5c451');
  }

  // Overhead HP & Poise
  const hpPct = Math.max(0, dummy.hp / dummy.maxHp);
  pxRect(ctx, x - 16, y - 50, 32, 3.5, '#0b0d13');
  pxRect(ctx, x - 15, y - 49, 30 * hpPct, 1.0, '#c9433e');
  const poisePct = Math.max(0, dummy.poise / dummy.maxPoise);
  pxRect(ctx, x - 15, y - 47.5, 30 * poisePct, 1.0, '#d99b38');
}

// Blasphemous-Style High-Detail Pixel Player Knight (~72px tall in 960x540) with Dual Articulated Arms
export function renderPlayer(
  ctx: CanvasRenderingContext2D,
  player: PlayerEntity,
  time: number
): void {
  // Pixelated spectral roll afterimages
  player.afterimages.forEach((img) => {
    ctx.save();
    ctx.globalAlpha = img.alpha * 0.34;
    pxEllipse(ctx, img.x, img.y - 11, 7, 6.5, '#7c9bc4');
    ctx.restore();
  });

  const x = snap(player.x);
  const y = snap(player.y);
  const f = player.facing;
  const flash = player.hitFlashTimer > 0;
  const isIFrame = player.invulnTimer > 0;

  // Ground shadow
  pxEllipse(ctx, x, y, 10, 2.2, 'rgba(0,0,0,0.58)');

  const outline = flash ? '#ffffff' : '#090b10';
  const steelDark = flash ? '#ffffff' : isIFrame ? '#4a6285' : '#2a3142';
  const steelMid = flash ? '#ffffff' : isIFrame ? '#7b98bf' : '#5e6b85';
  const steelHi = flash ? '#ffffff' : isIFrame ? '#d4e6ff' : '#b2c2de';
  const cloakDark = flash ? '#ffffff' : '#3d1017';
  const cloakMid = flash ? '#ffffff' : '#7a2430';
  const cloakRim = flash ? '#ffffff' : '#a83c48';
  const brass = flash ? '#ffffff' : '#c9a65b';

  const backArmPal: ArmPalette = {
    upper: steelDark,
    forearm: steelDark,
    highlight: steelMid,
    gauntlet: steelMid,
    outline,
    pauldron: steelDark,
  };
  const frontArmPal: ArmPalette = {
    upper: steelMid,
    forearm: steelMid,
    highlight: steelHi,
    gauntlet: steelHi,
    outline,
    pauldron: steelMid,
  };

  // Dodge Roll somersault pose
  if (player.state === 'ROLL') {
    const spin = f * player.stateTimer * 18;
    const ox = Math.cos(spin) * 2;
    const oy = Math.sin(spin) * 2;
    pxEllipse(ctx, x - f * 1.5, y - 10, 8.5, 7, cloakMid, outline, cloakRim);
    pxEllipse(ctx, x + ox * 0.5, y - 10 + oy * 0.5, 6.5, 5.5, steelMid, outline, steelHi);
    pxEllipse(ctx, x + ox * 2.5, y - 11 + oy * 2.5, 2.2, 2.0, steelHi, outline);
    return;
  }

  const bob =
    player.state === 'WALK'
      ? Math.abs(Math.sin(player.walkCycle * 10)) * -1.8
      : player.state === 'IDLE'
      ? Math.sin(time * 3.1) * 0.6
      : 0;
  const stride = player.state === 'WALK' ? Math.sin(player.walkCycle * 10) : 0;
  const sway = Math.sin(time * 4.8 + x * 0.07) * 2.0;

  // Tattered crimson pixel cloak behind Knight
  drawTatteredCloak(
    ctx,
    x - f * 2.5,
    y - 24 + bob,
    x - f * 9,
    y - 3,
    6.5,
    10.5,
    f,
    sway,
    cloakDark,
    cloakMid,
    cloakRim,
    outline
  );

  // Back articulated leg
  const hipY = y - 12.5 + bob;
  const backHipX = x - f * 2;
  const frontHipX = x + f * 2;
  const backFootX = backHipX - stride * 4.5 - f * 1.2;
  const frontFootX = frontHipX + stride * 4.5 + f * 1.5;
  const backKneeX = (backHipX + backFootX) * 0.5 + f * 1.4;
  const frontKneeX = (frontHipX + frontFootX) * 0.5 + f * 1.6;
  const kneeY = y - 6.2 + bob * 0.4;

  pxSegment(ctx, backHipX, hipY, backKneeX, kneeY, 2.1, 1.6, steelDark, outline);
  pxSegment(ctx, backKneeX, kneeY, backFootX, y - 1, 1.6, 1.3, steelDark, outline);
  pxEllipse(ctx, backFootX + f * 1.2, y - 1, 2.5, 1.1, steelDark, outline);

  // Compute Weapon & Dual-Hand Pose BEFORE torso/arms so back arm draws cleanly behind torso
  const shoulderY = y - 22.5 + bob;
  const backShoulderX = x - f * 3.2;
  const frontShoulderX = x + f * 2.8;

  // Default poised poses
  let frontHandX = x + f * 5.8;
  let frontHandY = y - 16.5 + bob;
  let backHandX = x - f * 2.5;
  let backHandY = y - 15.5 + bob;
  let weaponAngle = f * 0.35;
  let backDaggerAngle = -f * 0.65;

  if (player.state === 'HITSTUN') {
    frontHandX = x + f * 7;
    frontHandY = y - 20 + bob;
    backHandX = x - f * 6.5;
    backHandY = y - 21 + bob;
    weaponAngle = f * 1.1;
    backDaggerAngle = -f * 1.2;
  } else if (player.state === 'FLASK') {
    // Front arm raises glowing Crimson Flask to visor; back arm steadies weapon at hip
    frontHandX = x + f * 6.2;
    frontHandY = y - 25.5 + bob;
    backHandX = x - f * 2.5;
    backHandY = y - 14.5 + bob;
    weaponAngle = -f * 0.45;
  } else if (player.weaponId === 'daggers') {
    if (player.state === 'LIGHT_ATTACK') {
      const p = Math.min(1, player.stateTimer / Math.max(0.01, player.stateDuration));
      const useFront = player.comboStep % 2 === 0;
      if (useFront) {
        frontHandX = x + f * (p < 0.3 ? 1.5 : 10.5);
        frontHandY = y - (p < 0.3 ? 21 : 17) + bob;
        weaponAngle = p < 0.3 ? -f * 0.9 : f * 1.65;
        backHandX = x - f * 4.5;
        backHandY = y - 15.5 + bob;
        backDaggerAngle = -f * 0.8;
      } else {
        backHandX = x + f * (p < 0.3 ? 2.5 : 11);
        backHandY = y - (p < 0.3 ? 20 : 18) + bob;
        backDaggerAngle = p < 0.3 ? -f * 0.85 : f * 1.5;
        frontHandX = x - f * 3;
        frontHandY = y - 15 + bob;
        weaponAngle = -f * 0.5;
      }
    } else if (player.state === 'HEAVY_ATTACK') {
      const p = Math.min(1, player.stateTimer / Math.max(0.01, player.stateDuration));
      if (p < 0.42) {
        // Crossed twin daggers pulled back/overhead
        frontHandX = x - f * 1.5;
        frontHandY = y - 26 + bob;
        backHandX = x + f * 2;
        backHandY = y - 25.5 + bob;
        weaponAngle = -f * 1.1;
        backDaggerAngle = f * 0.9;
      } else {
        // Wide twin scissor rip forward
        frontHandX = x + f * 11;
        frontHandY = y - 15.5 + bob;
        backHandX = x + f * 9.5;
        backHandY = y - 20 + bob;
        weaponAngle = f * 1.75;
        backDaggerAngle = f * 1.25;
      }
    } else {
      // Twin-dagger hunter guard
      frontHandX = x + f * 6.5;
      frontHandY = y - 17 + bob;
      backHandX = x - f * 4.8;
      backHandY = y - 16 + bob;
      weaponAngle = f * 0.6;
      backDaggerAngle = -f * 0.85;
    }
  } else if (player.weaponId === 'longsword') {
    if (player.state === 'HEAVY_ATTACK') {
      const p = Math.min(1, player.stateTimer / Math.max(0.01, player.stateDuration));
      if (p < 0.45) {
        weaponAngle = -f * 0.9;
        frontHandX = x - f * 1.5;
        frontHandY = y - 26 + bob;
      } else {
        weaponAngle = f * 1.72;
        frontHandX = x + f * 8.5;
        frontHandY = y - 15 + bob;
      }
      // Two-handed grip along the pommel
      backHandX = frontHandX - Math.sin(weaponAngle) * 2.5;
      backHandY = frontHandY + Math.cos(weaponAngle) * 2.5;
    } else if (player.state === 'LIGHT_ATTACK') {
      const p = Math.min(1, player.stateTimer / Math.max(0.01, player.stateDuration));
      const swingDir = player.comboStep % 2 === 0 ? 1 : -1;
      weaponAngle = p < 0.3 ? -f * 0.85 * swingDir : f * 1.55 * swingDir;
      frontHandX = x + f * (p < 0.3 ? 3 : 8.2);
      frontHandY = y - 17.5 + bob;
      backHandX = frontHandX - Math.sin(weaponAngle) * 2.4;
      backHandY = frontHandY + Math.cos(weaponAngle) * 2.4;
    } else {
      // Two-handed poised guard stance
      weaponAngle = f * 0.42;
      frontHandX = x + f * 5.8;
      frontHandY = y - 17.5 + bob;
      backHandX = frontHandX - Math.sin(weaponAngle) * 2.4;
      backHandY = frontHandY + Math.cos(weaponAngle) * 2.4;
    }
  } else {
    // Gale-Pike Spear: two-handed shaft grip
    if (player.state === 'LIGHT_ATTACK' || player.state === 'HEAVY_ATTACK') {
      const p = Math.min(1, player.stateTimer / Math.max(0.01, player.stateDuration));
      const thrust = p < 0.36 ? -5.5 * (p / 0.36) : p < 0.58 ? 14 : 14 * (1 - (p - 0.58) / 0.42);
      weaponAngle = f * (Math.PI / 2);
      frontHandX = x + f * (5.5 + thrust);
      frontHandY = y - 17 + bob;
      backHandX = frontHandX - f * 7.5;
      backHandY = y - 17.5 + bob;
    } else {
      weaponAngle = f * 1.15;
      frontHandX = x + f * 5;
      frontHandY = y - 16.5 + bob;
      const dx = Math.sin(weaponAngle);
      const dy = -Math.cos(weaponAngle);
      backHandX = frontHandX - dx * 6.5;
      backHandY = frontHandY - dy * 6.5;
    }
  }

  // Draw BACK ARM first (behind torso)
  drawArticulatedArm(
    ctx,
    backShoulderX,
    shoulderY,
    backHandX,
    backHandY,
    5.2,
    5.2,
    -f as 1 | -1,
    1.5,
    1.2,
    backArmPal,
    2.6,
    2.0
  );

  // If Dual Daggers, draw off-hand dagger held by backHand
  if (player.weaponId === 'daggers') {
    drawPixelDagger(ctx, backHandX, backHandY, backDaggerAngle, f, flash);
  }

  // Front articulated leg
  pxSegment(ctx, frontHipX, hipY, frontKneeX, kneeY, 2.2, 1.7, steelMid, outline, steelHi);
  pxSegment(ctx, frontKneeX, kneeY, frontFootX, y - 1, 1.7, 1.4, steelMid, outline, steelHi);
  pxEllipse(ctx, frontFootX + f * 1.3, y - 1, 2.7, 1.2, steelMid, outline, steelHi);

  // Sculpted Cuirass & Mail Skirt
  pxEllipse(ctx, x, y - 18.5 + bob, 5.2, 6.2, steelMid, outline, steelHi);
  pxRect(ctx, x - 3.5, y - 22 + bob, 7, 1.5, steelHi);
  // Leather waist belt & brass buckle
  pxRect(ctx, x - 4.5, y - 14.5 + bob, 9, 1.8, flash ? '#ffffff' : '#4a321f');
  pxRect(ctx, x + f * 0.5 - 1, y - 14.8 + bob, 2, 2.2, brass);

  // Gothic Sallet Helm + Visor Beak + Flowing Plume
  const headX = x + f * 0.8;
  const headY = y - 28.5 + bob;
  // Crimson crest plume
  pxSegment(
    ctx,
    headX - f * 1.5,
    headY - 4,
    headX - f * 8.5 + sway * 0.35,
    headY - 2.5,
    1.8,
    0.8,
    cloakMid,
    outline,
    cloakRim
  );
  pxEllipse(ctx, headX, headY, 4.4, 4.8, steelMid, outline, steelHi);
  // Pointed visor beak
  pxSegment(ctx, headX + f * 1.5, headY + 0.5, headX + f * 5.2, headY + 1, 2.0, 0.7, steelMid, outline, steelHi);
  // Glowing eye slit
  pxRect(ctx, headX + (f > 0 ? 1.5 : -4.2), headY - 0.8, 2.8, 1.0, '#f5dea0');

  // Primary Weapon (held by Front Hand — or Back Hand if drinking Flask)
  if (player.state === 'FLASK') {
    // Draw stowed weapon at back hand
    if (player.weaponId === 'longsword') {
      drawPixelLongsword(ctx, backHandX, backHandY, weaponAngle, flash);
    } else if (player.weaponId === 'spear') {
      drawPixelSpear(ctx, backHandX, backHandY, weaponAngle, flash);
    }
    // Front arm + Glowing Crimson Flask
    drawArticulatedArm(
      ctx,
      frontShoulderX,
      shoulderY,
      frontHandX,
      frontHandY,
      5.2,
      5.2,
      -f as 1 | -1,
      1.6,
      1.3,
      frontArmPal,
      3.0,
      2.2
    );
    pxEllipse(ctx, frontHandX + f * 0.8, frontHandY - 1.5, 2.2, 2.5, '#f5c451', outline, '#fff6cc');
    pxRect(ctx, frontHandX + f * 0.3, frontHandY - 4.2, 1.2, 1.2, '#b2c2de');
    const healAura = ctx.createRadialGradient(x, y - 18, 2, x, y - 18, 18);
    healAura.addColorStop(0, 'rgba(245, 196, 81, 0.35)');
    healAura.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = healAura;
    ctx.fillRect(x - 18, y - 36, 36, 36);
    return;
  }

  if (player.weaponId === 'daggers') {
    drawPixelDagger(ctx, frontHandX, frontHandY, weaponAngle, f, flash);
  } else if (player.weaponId === 'longsword') {
    drawPixelLongsword(ctx, frontHandX, frontHandY, weaponAngle, flash);
  } else {
    drawPixelSpear(ctx, frontHandX, frontHandY, weaponAngle, flash);
  }

  // Draw FRONT ARM over weapon grip so gauntlet visibly wraps hilt
  drawArticulatedArm(
    ctx,
    frontShoulderX,
    shoulderY,
    frontHandX,
    frontHandY,
    5.2,
    5.2,
    -f as 1 | -1,
    1.7,
    1.35,
    frontArmPal,
    3.2,
    2.3
  );
}

function drawPixelDagger(
  ctx: CanvasRenderingContext2D,
  hx: number,
  hy: number,
  angle: number,
  f: 1 | -1,
  flash: boolean
): void {
  const dx = Math.sin(angle);
  const dy = -Math.cos(angle);
  const tipX = hx + dx * 13 + f * dy * 1.2;
  const tipY = hy + dy * 13 - f * dx * 1.2;
  const outline = flash ? '#ffffff' : '#0b0d13';
  const blade = flash ? '#ffffff' : '#b8c8e0';
  const edge = '#ffffff';
  pxSegment(ctx, hx + dx * 1, hy + dy * 1, tipX, tipY, 1.2, 0.4, blade, outline, edge);
  // Brass crossguard
  const px = -dy;
  const py = dx;
  pxSegment(ctx, hx - px * 2.5, hy - py * 2.5, hx + px * 2.5, hy + py * 2.5, 0.8, 0.8, flash ? '#ffffff' : '#c9a65b', outline);
}

function drawPixelLongsword(
  ctx: CanvasRenderingContext2D,
  hx: number,
  hy: number,
  angle: number,
  flash: boolean
): void {
  const dx = Math.sin(angle);
  const dy = -Math.cos(angle);
  const px = -dy;
  const py = dx;
  const outline = flash ? '#ffffff' : '#0b0d13';
  const blade = flash ? '#ffffff' : '#9aaac7';
  const edge = '#f5f9ff';
  const brass = flash ? '#ffffff' : '#c9a65b';

  // Grip & pommel extending below front hand (where back hand grips!)
  pxSegment(ctx, hx, hy, hx - dx * 5.2, hy - dy * 5.2, 1.0, 1.0, flash ? '#ffffff' : '#4a3222', outline);
  pxEllipse(ctx, hx - dx * 5.8, hy - dy * 5.8, 1.5, 1.5, brass, outline);
  // Winged crossguard
  pxSegment(ctx, hx - px * 4.5, hy - py * 4.5, hx + px * 4.5, hy + py * 4.5, 0.9, 0.9, brass, outline);
  // Fullered steel blade
  pxSegment(ctx, hx + dx * 1.2, hy + dy * 1.2, hx + dx * 24.5, hy + dy * 24.5, 1.5, 0.5, blade, outline, edge);
}

function drawPixelSpear(
  ctx: CanvasRenderingContext2D,
  hx: number,
  hy: number,
  angle: number,
  flash: boolean
): void {
  const dx = Math.sin(angle);
  const dy = -Math.cos(angle);
  const px = -dy;
  const py = dx;
  const outline = flash ? '#ffffff' : '#0b0d13';
  const shaft = flash ? '#ffffff' : '#6e5036';
  const brass = flash ? '#ffffff' : '#c9a65b';
  const blade = flash ? '#ffffff' : '#d2dff5';

  // Long ashwood shaft
  pxSegment(ctx, hx - dx * 11, hy - dy * 11, hx + dx * 24, hy + dy * 24, 0.95, 0.95, shaft, outline);
  // Brass winged collar
  pxSegment(
    ctx,
    hx + dx * 24 - px * 2.8,
    hy + dy * 24 - py * 2.8,
    hx + dx * 24 + px * 2.8,
    hy + dy * 24 + py * 2.8,
    1.0,
    1.0,
    brass,
    outline
  );
  // Leaf-shaped steel spearhead
  pxSegment(ctx, hx + dx * 25, hy + dy * 25, hx + dx * 39, hy + dy * 39, 2.0, 0.45, blade, outline, '#ffffff');
}

export function renderBoss(
  ctx: CanvasRenderingContext2D,
  boss: BossEntity,
  time: number,
  difficulty: DifficultyMode
): void {
  if (boss.id === 'sunless') {
    renderSunless(ctx, boss, time, difficulty);
    return;
  }
  renderMalakor(ctx, boss, time, difficulty);
}

// Blasphemous-Style High-Detail Pixel Boss: Malakor (~112px tall in 960x540) with Dual Armored Arms
function renderMalakor(
  ctx: CanvasRenderingContext2D,
  boss: BossEntity,
  time: number,
  difficulty: DifficultyMode
): void {
  if (boss.state === 'DEAD') {
    pxEllipse(ctx, boss.x, FLOOR_Y, 24, 4, 'rgba(0,0,0,0.52)');
    pxEllipse(ctx, boss.x, FLOOR_Y - 4.5, 20, 5.5, '#252936', '#0b0d13', '#49526b');
    pxEllipse(ctx, boss.x - 10, FLOOR_Y - 6, 6, 4.5, '#3b1017', '#0b0d13');
    return;
  }

  const x = snap(boss.x);
  const y = snap(boss.y);
  const f = boss.facing;
  const flash = boss.hitFlashTimer > 0;
  const p2 = boss.phase === 2;
  const nm = difficulty === 'NIGHTMARE';

  const heightAboveFloor = Math.max(0, FLOOR_Y - y);
  const shadowW = Math.max(11, 22 - heightAboveFloor * 0.12);
  pxEllipse(ctx, x, FLOOR_Y, shadowW, 3.6, 'rgba(0,0,0,0.62)');

  const outline = flash ? '#ffffff' : '#08090f';
  const armorDark = flash ? '#ffffff' : p2 ? '#291a26' : '#1b202d';
  const armorMid = flash ? '#ffffff' : p2 ? '#543546' : '#3a4257';
  const armorHi = flash ? '#ffffff' : p2 ? '#916378' : '#7684a6';
  const trim = flash ? '#ffffff' : nm ? '#e86835' : p2 ? '#de834b' : '#b89f68';
  const capeDark = flash ? '#ffffff' : p2 ? '#36070d' : '#24090e';
  const capeMid = flash ? '#ffffff' : p2 ? '#7d1620' : '#571a22';
  const capeRim = flash ? '#ffffff' : p2 ? '#b82e37' : '#852b35';

  const backArmPal: ArmPalette = {
    upper: armorDark,
    forearm: armorDark,
    highlight: armorMid,
    gauntlet: armorMid,
    outline,
    pauldron: armorDark,
  };
  const frontArmPal: ArmPalette = {
    upper: armorMid,
    forearm: armorMid,
    highlight: armorHi,
    gauntlet: trim,
    outline,
    pauldron: armorMid,
  };

  if (p2 && !flash) {
    const aura = ctx.createRadialGradient(x, y - 30, 6, x, y - 30, nm ? 52 : 42);
    aura.addColorStop(0, nm ? 'rgba(255, 76, 40, 0.26)' : 'rgba(255, 107, 61, 0.18)');
    aura.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = aura;
    ctx.fillRect(x - 54, y - 84, 108, 86);
  }

  // Staggered Kneeling Posture — both heavy armored arms braced onto planted greatsword
  if (boss.state === 'STAGGERED') {
    drawTatteredCloak(ctx, x - f * 4, y - 32, x - f * 16, y - 2, 10, 14, f, 1.5, capeDark, capeMid, capeRim, outline);
    pxSegment(ctx, x - 6, y - 13, x - 9, y - 1, 3.6, 2.8, armorDark, outline);
    pxSegment(ctx, x + 6, y - 13, x + 8, y - 1, 3.8, 3.0, armorMid, outline, armorHi);
    pxEllipse(ctx, x + f * 2, y - 22, 11, 10, armorMid, outline, armorHi);
    pxEllipse(ctx, x + f * 5, y - 35, 5.8, 6.2, armorMid, outline, armorHi);
    // Curved horns
    pxSegment(ctx, x + f * 3, y - 40, x + f * 0, y - 47, 1.5, 0.5, trim, outline);
    pxSegment(ctx, x + f * 6, y - 40, x + f * 9, y - 47, 1.5, 0.5, trim, outline);

    const swordX = x + f * 13;
    // Back arm bracing upper pommel
    drawArticulatedArm(ctx, x - f * 3, y - 29, swordX - f * 1, y - 33, 8.5, 8.5, -f as 1 | -1, 2.8, 2.2, backArmPal, 4.8, 3.4);
    // Planted greatsword
    drawMalakorGreatsword(ctx, swordX, y - 34, Math.PI, flash, p2, trim);
    // Front arm bracing crossguard
    drawArticulatedArm(ctx, x + f * 6, y - 28, swordX, y - 30, 8.5, 8.5, -f as 1 | -1, 3.0, 2.4, frontArmPal, 5.2, 3.6);

    // Golden pixel stagger ring
    const r = 24 + Math.sin(time * 12) * 2;
    for (let a = 0; a < 20; a++) {
      const ang = (a / 20) * Math.PI * 2 + time * 2.5;
      pxRect(ctx, x + Math.cos(ang) * r, y - 22 + Math.sin(ang) * r * 0.45, 1, 1, '#f5c451');
    }
    return;
  }

  // Phase Transition: Driving blazing greatsword into stone with both arms
  if (boss.state === 'PHASE_TRANSITION') {
    const pulse = Math.sin(time * 25) * 2.5;
    drawTatteredCloak(ctx, x - f * 4, y - 38, x - f * 14, y - 2, 11, 16, f, Math.sin(time * 12) * 3, capeDark, capeMid, capeRim, outline);
    pxSegment(ctx, x - 5, y - 16, x - 7, y - 1, 3.6, 2.8, armorDark, outline);
    pxSegment(ctx, x + 5, y - 16, x + 7, y - 1, 3.8, 3.0, armorMid, outline, armorHi);
    pxEllipse(ctx, x, y - 24, 11.5, 11.5, armorMid, outline, armorHi);
    pxEllipse(ctx, x, y - 40, 6.0, 6.5, armorMid, outline, armorHi);
    pxSegment(ctx, x - 4, y - 45, x - 8, y - 53, 1.6, 0.5, trim, outline);
    pxSegment(ctx, x + 4, y - 45, x + 8, y - 53, 1.6, 0.5, trim, outline);
    pxRect(ctx, x + (f > 0 ? 1 : -4.5), y - 41, 3.5, 1.5, '#ff4828');

    const swordX = x + f * 11;
    drawArticulatedArm(ctx, x - f * 6, y - 34, swordX - f * 1, y - 36, 9, 9, -f as 1 | -1, 2.8, 2.2, backArmPal, 5, 3.6);
    drawMalakorGreatsword(ctx, swordX, y - 38, Math.PI, flash, true, trim);
    drawArticulatedArm(ctx, x + f * 6, y - 34, swordX, y - 33, 9, 9, -f as 1 | -1, 3.0, 2.4, frontArmPal, 5.4, 3.8);

    // Expanding pixel cinder shockwave ring
    const ringR = 16 + pulse * 4;
    for (let a = 0; a < 22; a++) {
      const ang = (a / 22) * Math.PI * 2;
      pxRect(ctx, swordX + Math.cos(ang) * ringR, y - 8 + Math.sin(ang) * ringR * 0.35, 1.5, 1.5, '#ff6b3d');
    }
    return;
  }

  const walkBob =
    boss.state === 'STALK' || boss.state === 'RETREAT'
      ? Math.abs(Math.sin(boss.walkCycle * 7.5)) * -2
      : Math.sin(time * 2.4) * 0.7;
  const stride =
    boss.state === 'STALK' || boss.state === 'RETREAT'
      ? Math.sin(boss.walkCycle * 7.5)
      : 0;
  const capeSway = Math.sin(time * 4.0) * 3.0;

  // Flowing Tattered Royal Cape behind Malakor
  drawTatteredCloak(
    ctx,
    x - f * 4,
    y - 40 + walkBob,
    x - f * 14,
    y - 3,
    10,
    17,
    f,
    capeSway,
    capeDark,
    capeMid,
    capeRim,
    outline
  );

  // Articulated Heavy Greaves (Back + Front legs)
  const hipY = y - 19 + walkBob;
  const bFootX = x - f * 3 - stride * 6;
  const fFootX = x + f * 3 + stride * 6;
  const bKneeX = (x - f * 3 + bFootX) * 0.5 + f * 2;
  const fKneeX = (x + f * 3 + fFootX) * 0.5 + f * 2.5;
  const kneeY = y - 9.5 + walkBob * 0.4;

  pxSegment(ctx, x - f * 3, hipY, bKneeX, kneeY, 3.5, 2.7, armorDark, outline);
  pxSegment(ctx, bKneeX, kneeY, bFootX, y - 1, 2.7, 2.2, armorDark, outline);
  pxEllipse(ctx, bFootX + f * 1.5, y - 1, 3.4, 1.4, armorDark, outline);

  // Greatsword & Dual-Hand IK Targets
  let swordAngle = f * 0.42;
  let sx = x + f * 9.5;
  let sy = y - 28 + walkBob;
  let tipX = sx + Math.sin(swordAngle) * 44;
  let tipY = sy - Math.cos(swordAngle) * 44;

  if (boss.state === 'WINDUP') {
    if (
      boss.currentPattern === 'LUNGING_THRUST' ||
      boss.currentPattern === 'SEARING_DASH' ||
      boss.currentPattern === 'ABYSSAL_BLITZ' ||
      boss.currentPattern === 'ECLIPSE_PIERCE'
    ) {
      swordAngle = f * (Math.PI / 2);
      sx = x - f * 8;
      sy = y - 25 + walkBob;
      tipX = sx + f * 44;
      tipY = sy;
    } else if (
      boss.currentPattern === 'OVERHEAD_CRUSHER' ||
      boss.currentPattern === 'JUDGMENT_SLAM' ||
      boss.currentPattern === 'SOLAR_GUILLOTINE'
    ) {
      swordAngle = -f * 0.25;
      sx = x - f * 1;
      sy = y - 49 + walkBob;
      tipX = sx - f * 10;
      tipY = sy - 44;
    } else {
      swordAngle = -f * 1.18;
      sx = x - f * 6;
      sy = y - 34 + walkBob;
      tipX = sx - f * 36;
      tipY = sy - 16;
    }
  } else if (boss.state === 'ACTIVE') {
    if (
      boss.currentPattern === 'LUNGING_THRUST' ||
      boss.currentPattern === 'SEARING_DASH' ||
      boss.currentPattern === 'ABYSSAL_BLITZ' ||
      boss.currentPattern === 'ECLIPSE_PIERCE'
    ) {
      swordAngle = f * (Math.PI / 2);
      sx = x + f * 15;
      sy = y - 24 + walkBob;
    } else {
      swordAngle = f * 1.72;
      sx = x + f * 13;
      sy = y - 24 + walkBob;
    }
  } else if (boss.state === 'RECOVERY') {
    swordAngle = f * 1.98;
    sx = x + f * 10;
    sy = y - 20 + walkBob;
  } else if (boss.state === 'AIRBORNE') {
    swordAngle = f * 3.1;
    sx = x + f * 5;
    sy = y - 23;
  }

  // Two-handed grip offset: Front hand holds near crossguard (sx, sy); Back hand holds lower pommel grip!
  const gripDirX = Math.sin(swordAngle);
  const gripDirY = -Math.cos(swordAngle);
  const backHandX = sx - gripDirX * 5.2;
  const backHandY = sy - gripDirY * 5.2;

  const shoulderY = y - 37.5 + walkBob;
  const backShoulderX = x - f * 7.5;
  const frontShoulderX = x + f * 7.5;

  // Draw BACK ARM reaching behind/across to lower greatsword grip
  drawArticulatedArm(
    ctx,
    backShoulderX,
    shoulderY,
    backHandX,
    backHandY,
    9.2,
    9.2,
    -f as 1 | -1,
    2.6,
    2.1,
    backArmPal,
    5.2,
    3.8
  );

  // Front leg
  pxSegment(ctx, x + f * 3, hipY, fKneeX, kneeY, 3.7, 2.9, armorMid, outline, armorHi);
  pxSegment(ctx, fKneeX, kneeY, fFootX, y - 1, 2.9, 2.3, armorMid, outline, armorHi);
  pxEllipse(ctx, fFootX + f * 1.5, y - 1, 3.6, 1.5, armorMid, outline, armorHi);

  // Sculpted Dark-Iron Breastplate + Solar Crest
  pxEllipse(ctx, x, y - 29 + walkBob, 10.5, 11.5, armorMid, outline, armorHi);
  pxRect(ctx, x - 6, y - 22 + walkBob, 12, 2.5, trim);
  pxEllipse(ctx, x + f * 1.5, y - 31 + walkBob, 3.2, 3.2, armorDark, trim);

  // Horned Crown-Helm
  const hx = x + f * 1;
  const hy = y - 46.5 + walkBob;
  // Curved horns
  pxSegment(ctx, hx - 3.5, hy - 3, hx - 7.5, hy - 14, 1.8, 0.5, trim, outline);
  pxSegment(ctx, hx + 3.5, hy - 3, hx + 7.5, hy - 14, 1.8, 0.5, trim, outline);
  pxEllipse(ctx, hx, hy, 5.8, 6.6, armorMid, outline, armorHi);
  // Glowing visor eyes
  pxRect(ctx, hx + (f > 0 ? 1.2 : -4.8), hy - 1.2, 3.6, 1.5, nm ? '#ff4428' : p2 ? '#ff6238' : '#f2c968');

  // Runed Greatsword
  drawMalakorGreatsword(ctx, sx, sy, swordAngle, flash, p2, trim);

  // Draw FRONT ARM with spiked pauldron & plated gauntlet gripping upper hilt
  drawArticulatedArm(
    ctx,
    frontShoulderX,
    shoulderY,
    sx,
    sy,
    9.2,
    9.2,
    -f as 1 | -1,
    2.9,
    2.3,
    frontArmPal,
    5.8,
    4.0
  );

  // Subtle pixel gleam star at tip during windup
  if (boss.bladeGleam > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(0.85, boss.bladeGleam);
    const gx = snap(tipX);
    const gy = snap(tipY);
    const gleamCol = p2 ? '#ff8e52' : '#eef4ff';
    pxRect(ctx, gx - 3.5, gy, 7, P, gleamCol);
    pxRect(ctx, gx, gy - 3.5, P, 7, gleamCol);
    ctx.restore();
  }
}

function drawMalakorGreatsword(
  ctx: CanvasRenderingContext2D,
  hx: number,
  hy: number,
  angle: number,
  flash: boolean,
  p2: boolean,
  trim: string
): void {
  const dx = Math.sin(angle);
  const dy = -Math.cos(angle);
  const px = -dy;
  const py = dx;
  const outline = flash ? '#ffffff' : '#090b10';
  const bladeCol = flash ? '#ffffff' : p2 ? '#d44824' : '#8d9cb8';
  const edgeCol = flash ? '#ffffff' : p2 ? '#ffde8a' : '#f2f7ff';

  // Long two-handed grip & pommel
  pxSegment(ctx, hx, hy, hx - dx * 8.5, hy - dy * 8.5, 1.4, 1.3, flash ? '#ffffff' : '#3d271c', outline);
  pxEllipse(ctx, hx - dx * 9.5, hy - dy * 9.5, 2.2, 2.2, trim, outline);

  // Massive Runed Greatsword Blade
  pxSegment(ctx, hx + dx * 1.5, hy + dy * 1.5, hx + dx * 45, hy + dy * 45, 2.8, 0.7, bladeCol, outline, edgeCol);

  // Spiked Crossguard
  pxSegment(ctx, hx - px * 8, hy - py * 8, hx + px * 8, hy + py * 8, 1.3, 1.3, trim, outline);
}

// Blasphemous-Style High-Detail Pixel Beast: Sunless (~82px tall x ~132px long in 960x540)
function renderSunless(
  ctx: CanvasRenderingContext2D,
  boss: BossEntity,
  time: number,
  difficulty: DifficultyMode
): void {
  if (boss.state === 'DEAD') {
    pxEllipse(ctx, boss.x, FLOOR_Y, 29, 4.5, 'rgba(0,0,0,0.55)');
    pxEllipse(ctx, boss.x, FLOOR_Y - 5.5, 25, 6.5, '#191b28', '#08090e', '#3c435e');
    return;
  }

  const x = snap(boss.x);
  const y = snap(boss.y);
  const f = boss.facing;
  const flash = boss.hitFlashTimer > 0;
  const p2 = boss.phase === 2;
  const nm = difficulty === 'NIGHTMARE';

  const heightAboveFloor = Math.max(0, FLOOR_Y - y);
  const shadowW = Math.max(14, 29 - heightAboveFloor * 0.14);
  pxEllipse(ctx, x, FLOOR_Y, shadowW, 4, 'rgba(0,0,0,0.62)');

  const outline = flash ? '#ffffff' : '#07080d';
  const furDark = flash ? '#ffffff' : p2 ? '#1a1026' : '#141724';
  const furMid = flash ? '#ffffff' : p2 ? '#3b2454' : '#2a3047';
  const furHi = flash ? '#ffffff' : p2 ? '#6e4996' : '#566285';
  const boneCol = flash ? '#ffffff' : '#b7c0d6';
  const eyeCol = flash ? '#ffffff' : nm ? '#ff4a7e' : p2 ? '#e07aff' : '#b599ff';
  const clawCol = flash ? '#ffffff' : p2 ? '#f0b8ff' : '#dce4f5';

  const farLimbPal: ArmPalette = {
    upper: furDark,
    forearm: furDark,
    highlight: furMid,
    gauntlet: clawCol,
    outline,
  };
  const nearLimbPal: ArmPalette = {
    upper: furMid,
    forearm: furMid,
    highlight: furHi,
    gauntlet: clawCol,
    outline,
  };

  if (p2 && !flash) {
    const aura = ctx.createRadialGradient(x, y - 22, 6, x, y - 22, nm ? 54 : 44);
    aura.addColorStop(0, nm ? 'rgba(214, 64, 145, 0.28)' : 'rgba(154, 92, 240, 0.22)');
    aura.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = aura;
    ctx.fillRect(x - 56, y - 78, 112, 82);
  }

  // Collapsed Staggered Wolf Pose
  if (boss.state === 'STAGGERED') {
    pxEllipse(ctx, x, y - 9.5, 23, 8.5, furMid, outline, furHi);
    pxEllipse(ctx, x + f * 20, y - 8.5, 8.5, 5.5, furMid, outline, boneCol);
    pxSegment(ctx, x + f * 12, y - 6, x + f * 25, y - 2, 2.5, 1.8, furMid, outline);
    pxRect(ctx, x + f * 21, y - 10, 3, 1.5, '#f5c451');

    const r = 26 + Math.sin(time * 12) * 2;
    for (let a = 0; a < 20; a++) {
      const ang = (a / 20) * Math.PI * 2 + time * 2.5;
      pxRect(ctx, x + Math.cos(ang) * r, y - 14 + Math.sin(ang) * r * 0.45, 1, 1, '#f5c451');
    }
    return;
  }

  // Phase Transition: Reared Back Howling Skyward
  if (boss.state === 'PHASE_TRANSITION') {
    const pulse = Math.sin(time * 24) * 3;
    pxSegment(ctx, x - f * 8, y - 10, x - f * 2, y - 34, 8, 9.5, furMid, outline, furHi);
    pxEllipse(ctx, x + f * 2, y - 41, 8, 5.5, furMid, outline, boneCol);
    pxRect(ctx, x + f * 3, y - 43, 3, 1.5, eyeCol);
    // Raised muscular forelegs
    drawArticulatedArm(ctx, x + f * 4, y - 28, x + f * 14, y - 38, 9, 9, f, 2.8, 2.0, nearLimbPal);
    drawArticulatedArm(ctx, x - f * 2, y - 28, x + f * 11, y - 41, 9, 9, f, 2.5, 1.8, farLimbPal);

    const ringR = 20 + pulse * 4;
    for (let a = 0; a < 22; a++) {
      const ang = (a / 22) * Math.PI * 2;
      pxRect(ctx, x + Math.cos(ang) * ringR, y - 20 + Math.sin(ang) * ringR * 0.4, 1.5, 1.5, eyeCol);
    }
    return;
  }

  const isPounceWindup =
    boss.state === 'WINDUP' &&
    (boss.currentPattern === 'FANG_LUNGE' ||
      boss.currentPattern === 'PROWL_POUNCE' ||
      boss.currentPattern === 'ECLIPSE_LEAP' ||
      boss.currentPattern === 'PHANTOM_POUNCE');
  const isRearedWindup =
    boss.state === 'WINDUP' &&
    (boss.currentPattern === 'BEAST_CLAW_COMBO' ||
      boss.currentPattern === 'RAVENOUS_TRIPLE_REND' ||
      boss.currentPattern === 'ABYSSAL_HOWL_NOVA' ||
      boss.currentPattern === 'SAVAGE_CROSS_REND');

  const walkBob =
    boss.state === 'STALK' || boss.state === 'RETREAT'
      ? Math.abs(Math.sin(boss.walkCycle * 9)) * -2.2
      : Math.sin(time * 3.5) * 0.7;
  const stride =
    boss.state === 'STALK' || boss.state === 'RETREAT'
      ? Math.sin(boss.walkCycle * 9)
      : 0;

  const bodyY = y - 19 + walkBob + (isPounceWindup ? 4.5 : isRearedWindup ? -4.5 : 0);
  const chestY = bodyY + (isRearedWindup ? -4 : isPounceWindup ? 2.5 : -1);
  const haunchY = bodyY + (isRearedWindup ? 3 : 1);

  // Sinuous tufted pixel tail
  const tailSway = Math.sin(time * 6.5) * 3.5;
  pxSegment(ctx, x - f * 18, haunchY, x - f * 29, haunchY - 3 + tailSway * 0.5, 3.2, 2.2, furDark, outline);
  pxSegment(ctx, x - f * 29, haunchY - 3 + tailSway * 0.5, x - f * 38, haunchY - 5 + tailSway, 2.2, 0.8, furMid, outline, furHi);

  // Far-side Hindleg (darker depth)
  const hindHipX = x - f * 14;
  drawArticulatedArm(
    ctx,
    hindHipX - f * 2,
    haunchY + 2,
    hindHipX + stride * 5.5 - f * 4,
    y - 1.5,
    9.5,
    9.5,
    -f as 1 | -1,
    3.0,
    1.7,
    farLimbPal
  );

  // Far-side Foreleg (darker depth, raises with near foreleg during swipe!)
  const foreShoulderX = x + f * 12;
  if (isRearedWindup) {
    drawArticulatedArm(ctx, foreShoulderX - f * 2, chestY, foreShoulderX + f * 9, chestY - 11, 9, 9, f, 2.8, 1.8, farLimbPal);
  } else if (boss.state === 'ACTIVE') {
    drawArticulatedArm(ctx, foreShoulderX - f * 2, chestY, foreShoulderX + f * 14, chestY + 2, 9, 9, -f as 1 | -1, 2.8, 1.8, farLimbPal);
  } else {
    drawArticulatedArm(
      ctx,
      foreShoulderX - f * 2,
      chestY + 2,
      foreShoulderX - stride * 5.5 + f * 1,
      y - 1.5,
      9.5,
      9.5,
      f,
      2.8,
      1.8,
      farLimbPal
    );
  }

  // Muscular Wolf Haunches, Narrow Waist & Deep Ribcage (Pixel-segmented anatomy)
  pxEllipse(ctx, x - f * 11, haunchY + 1, 9.5, 7.5, furMid, outline, furHi);
  pxSegment(ctx, x - f * 12, haunchY, x + f * 10, chestY, 7.2, 10.2, furMid, outline, furHi);
  pxEllipse(ctx, x + f * 11, chestY, 10.5, 9.5, furMid, outline, furHi);

  // Layered Pixel Fur Ruff & Dorsal Bone-Ash Spine Ridges
  for (let s = -2; s <= 2; s++) {
    const sx = x + f * (s * 5.5);
    const sy = chestY + (2 - s) * (isRearedWindup ? 1.5 : 0.4) - 8;
    pxSegment(ctx, sx, sy + 2, sx - f * 2.5, sy - 4 + Math.abs(s) * 0.7, 1.8, 0.5, boneCol, outline);
  }

  // Sculpted Lupine Skull-Crest Head, Pointed Ears & Snapping Fangs
  const hx = x + f * 21;
  const hy = chestY - 5.5;

  // Pointed wolf ears
  pxSegment(ctx, hx - f * 3, hy - 4, hx - f * 6.5, hy - 13, 2.2, 0.5, furMid, outline, furHi);
  pxSegment(ctx, hx - f * 0.5, hy - 4.5, hx - f * 2.5, hy - 12, 1.8, 0.5, furDark, outline);

  // Cranium & Snout
  pxEllipse(ctx, hx, hy - 1, 7.5, 5.5, furMid, outline, furHi);
  pxSegment(ctx, hx + f * 2, hy - 2, hx + f * 13.5, hy - 0.5, 3.6, 1.8, furMid, outline, boneCol);
  // Bone skull crest along snout bridge
  pxSegment(ctx, hx - f * 2, hy - 4.5, hx + f * 11, hy - 1.5, 1.6, 0.7, boneCol, outline);

  // Hinged Lower Jaw + Ivory Fangs
  const jawDrop =
    boss.state === 'ACTIVE' &&
    (boss.currentPattern === 'FANG_LUNGE' || boss.currentPattern === 'SAVAGE_CROSS_REND')
      ? 4.2
      : 1.5;
  pxSegment(ctx, hx + f * 1, hy + 2.5, hx + f * 11.5, hy + 2.5 + jawDrop, 2.0, 1.0, furDark, outline);
  pxRect(ctx, hx + f * 9.5, hy + 1, 1.5, 2.5, '#f2f5fc');
  pxRect(ctx, hx + f * 7.5, hy + 1, 1.2, 2.0, '#f2f5fc');

  // Glowing Abyssal Wolf Eye
  pxRect(ctx, hx + f * 2.5, hy - 2.8, 3.2, 1.5, eyeCol);

  if (boss.bladeGleam > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(0.85, boss.bladeGleam);
    const gx = snap(hx + f * 4);
    const gy = snap(hy - 2);
    pxRect(ctx, gx - 3.5, gy, 7, P, eyeCol);
    pxRect(ctx, gx, gy - 3.5, P, 7, eyeCol);
    ctx.restore();
  }

  // Near-side Muscular Hindleg
  drawArticulatedArm(
    ctx,
    hindHipX + f * 1,
    haunchY + 2,
    hindHipX - stride * 6.5 - f * 2.5,
    y - 1.5,
    9.8,
    9.8,
    -f as 1 | -1,
    3.8,
    2.0,
    nearLimbPal
  );

  // Near-side Muscular Foreleg & Razor Pixel Claws
  if (isRearedWindup) {
    const clawX = foreShoulderX + f * 12;
    const clawY = chestY - 12;
    drawArticulatedArm(ctx, foreShoulderX, chestY, clawX, clawY, 9.5, 9.5, f, 3.5, 2.2, nearLimbPal);
    for (let c = -1; c <= 1; c++) {
      pxSegment(ctx, clawX, clawY + c * 1.6, clawX + f * 6, clawY + c * 2.2 + 2, 0.9, 0.3, clawCol, outline);
    }
  } else if (boss.state === 'ACTIVE') {
    const clawX = foreShoulderX + f * 17;
    const clawY = chestY + 3.5;
    drawArticulatedArm(ctx, foreShoulderX, chestY, clawX, clawY, 9.5, 9.5, -f as 1 | -1, 3.5, 2.2, nearLimbPal);
    for (let c = -1; c <= 1; c++) {
      pxSegment(ctx, clawX, clawY + c * 1.6, clawX + f * 6.5, clawY + c * 2.0 + 1, 1.0, 0.3, clawCol, outline);
    }
  } else {
    const fFoot = foreShoulderX + stride * 6.5 + f * 2.5;
    drawArticulatedArm(ctx, foreShoulderX, chestY + 2, fFoot, y - 1.5, 9.8, 9.8, f, 3.6, 2.1, nearLimbPal);
    pxSegment(ctx, fFoot, y - 1.5, fFoot + f * 4.2, y - 0.5, 1.1, 0.4, clawCol, outline);
  }
}

export function renderSlashArcs(ctx: CanvasRenderingContext2D, arcs: SlashArc[]): void {
  arcs.forEach((arc) => {
    const alpha = Math.max(0, arc.life / arc.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    const x = snap(arc.x);
    const y = snap(arc.y);
    const f = arc.facing;

    if (arc.kind === 'SPEAR') {
      const tip = x + f * arc.reach;
      pxSegment(ctx, x, y, tip, y, 2.2, 0.5, arc.color, undefined, '#ffffff');
    } else if (arc.kind === 'SHOCKWAVE') {
      const progress = 1 - alpha;
      const spread = arc.reach * (0.45 + progress * 0.65);
      pxEllipse(ctx, x, FLOOR_Y - 2, spread, 5.5 * alpha, arc.color, undefined, '#fff2cc');
    } else if (arc.kind === 'CLAW') {
      [-6, 0, 6].forEach((dy, idx) => {
        const len = arc.reach * 0.65;
        pxSegment(
          ctx,
          x - f * 4,
          y + dy - 5,
          x + f * len,
          y + dy + 5,
          idx === 1 ? 1.8 : 1.2,
          0.4,
          idx === 1 ? '#ffffff' : arc.color
        );
      });
    } else if (arc.kind === 'BITE') {
      const biteX = x + f * (arc.reach * 0.45);
      pxSegment(ctx, biteX - 8, y - 7, biteX + 8, y - 2, 1.5, 0.8, arc.color, undefined, '#ffffff');
      pxSegment(ctx, biteX - 8, y + 7, biteX + 8, y + 2, 1.5, 0.8, arc.color, undefined, '#ffffff');
    } else {
      const r = arc.reach * 0.76;
      const steps = 16;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const ang = (f > 0 ? -Math.PI * 0.44 : Math.PI * 0.56) + t * Math.PI * 0.88;
        const px = x + Math.cos(ang) * r;
        const py = y + Math.sin(ang) * r;
        const thick = Math.sin(t * Math.PI) * (arc.isHeavy ? 2.6 : 1.8) + 0.5;
        pxEllipse(ctx, px, py, thick, thick, arc.color, undefined, '#ffffff');
      }
    }

    ctx.restore();
  });
}

export function renderParticles(ctx: CanvasRenderingContext2D, particles: Particle[]): void {
  particles.forEach((p) => {
    const a = Math.max(0, (p.life / p.maxLife) * p.alpha);
    ctx.save();
    ctx.globalAlpha = a;
    pxRect(ctx, p.x, p.y, p.size * 0.85, p.size * 0.85, p.color);
    ctx.restore();
  });
}

export function renderCallouts(ctx: CanvasRenderingContext2D, callouts: FloatingCallout[]): void {
  callouts.forEach((c) => {
    const a = Math.min(1, (c.life / c.maxLife) * 1.4);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.font = `700 ${(8.5 * c.scale).toFixed(1)}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#090a0e';
    ctx.fillText(c.text, snap(c.x + 0.5), snap(c.y + 0.5));
    ctx.fillStyle = c.color;
    ctx.fillText(c.text, snap(c.x), snap(c.y));
    ctx.restore();
  });
}

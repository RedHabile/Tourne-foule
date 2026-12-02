import type { Game } from './engine';
import type { Person, Vehicle, Actor } from './types';
import { TAU, type Cam, sxp, syp, inkA, groundEllipse, starPath, SERIF, SANS } from './cam';
import { clamp } from './constants';

export type Pose = 'stand' | 'walk' | 'cheer' | 'ride' | 'flail';

/** Adds a stick figure's limbs to the current path. Returns the bob offset. */
function figureLines(ctx: CanvasRenderingContext2D, sx: number, sy: number, h: number, phase: number, moving: boolean, pose: Pose, dir: number): number {
  const bob = moving ? Math.abs(Math.sin(phase)) * 0.045 * h : Math.sin(phase * 0.5) * 0.012 * h;
  const hip = sy - 0.42 * h - bob;
  const neck = sy - 0.74 * h - bob;
  const sw = moving ? Math.sin(phase) * 0.13 * h : 0;
  const arm = moving ? sw * 0.7 : 0;
  if (pose === 'cheer' || pose === 'flail') {
    const lift = pose === 'flail' ? 0.08 * h : 0;
    ctx.moveTo(sx, hip);
    ctx.lineTo(sx - 0.14 * h, sy - lift);
    ctx.moveTo(sx, hip);
    ctx.lineTo(sx + 0.14 * h, sy - lift);
  } else if (pose === 'ride') {
    ctx.moveTo(sx, hip);
    ctx.lineTo(sx - 0.09 * h, sy);
    ctx.moveTo(sx, hip);
    ctx.lineTo(sx + 0.09 * h, sy);
  } else {
    ctx.moveTo(sx, hip);
    ctx.lineTo(sx - 0.09 * h + sw, sy);
    ctx.moveTo(sx, hip);
    ctx.lineTo(sx + 0.09 * h - sw, sy);
  }
  ctx.moveTo(sx, hip);
  ctx.lineTo(sx, neck);
  const sh = neck + 0.03 * h;
  if (pose === 'cheer' || pose === 'flail') {
    ctx.moveTo(sx, sh);
    ctx.lineTo(sx - 0.2 * h, neck - 0.2 * h);
    ctx.moveTo(sx, sh);
    ctx.lineTo(sx + 0.2 * h, neck - 0.2 * h);
  } else if (pose === 'ride') {
    ctx.moveTo(sx, sh);
    ctx.lineTo(sx + dir * 0.2 * h, neck + 0.12 * h);
    ctx.moveTo(sx, sh);
    ctx.lineTo(sx + dir * 0.14 * h, neck + 0.26 * h);
  } else {
    ctx.moveTo(sx, sh);
    ctx.lineTo(sx - 0.15 * h, neck + 0.25 * h + arm);
    ctx.moveTo(sx, sh);
    ctx.lineTo(sx + 0.15 * h, neck + 0.25 * h - arm);
  }
  return bob;
}

function headPath(ctx: CanvasRenderingContext2D, sx: number, sy: number, h: number, bob: number) {
  const r = 0.125 * h;
  const cy = sy - 0.86 * h - bob;
  ctx.moveTo(sx + r, cy);
  ctx.arc(sx, cy, r, 0, TAU);
}

function hatPath(ctx: CanvasRenderingContext2D, sx: number, sy: number, h: number, bob: number) {
  const hy = sy - 0.86 * h - bob;
  ctx.rect(sx - 0.2 * h, hy - 0.16 * h, 0.4 * h, 0.06 * h);
  ctx.rect(sx - 0.12 * h, hy - 0.3 * h, 0.24 * h, 0.16 * h);
}

function skirtPath(ctx: CanvasRenderingContext2D, sx: number, sy: number, h: number, bob: number) {
  const hip = sy - 0.42 * h - bob;
  ctx.moveTo(sx - 0.08 * h, hip);
  ctx.lineTo(sx + 0.08 * h, hip);
  ctx.lineTo(sx + 0.16 * h, hip + 0.2 * h);
  ctx.lineTo(sx - 0.16 * h, hip + 0.2 * h);
  ctx.closePath();
}

function bagPath(ctx: CanvasRenderingContext2D, sx: number, sy: number, h: number, bob: number) {
  const hip = sy - 0.42 * h - bob;
  ctx.rect(sx + 0.15 * h, hip - 0.08 * h, 0.14 * h, 0.16 * h);
}

function specialDecor(ctx: CanvasRenderingContext2D, c: Cam, p: Person, sx: number, sy: number, h: number, bob: number, t: number) {
  const neck = sy - 0.74 * h - bob;
  ctx.strokeStyle = c.ink;
  ctx.fillStyle = c.ink;
  ctx.lineWidth = Math.max(1.2, 0.06 * h);
  switch (p.kind) {
    case 'idol': {
      starPath(ctx, sx, sy - 1.4 * h - bob, 0.24 * h, t * 2);
      ctx.fill();
      for (let i = 0; i < 2; i++) {
        const a = t * 4 + i * Math.PI;
        const px = sx + Math.cos(a) * 0.5 * h;
        const py = sy - 1.0 * h + Math.sin(a) * 0.25 * h;
        ctx.beginPath();
        ctx.moveTo(px - 0.08 * h, py);
        ctx.lineTo(px + 0.08 * h, py);
        ctx.moveTo(px, py - 0.08 * h);
        ctx.lineTo(px, py + 0.08 * h);
        ctx.stroke();
      }
      break;
    }
    case 'fan': {
      ctx.beginPath();
      ctx.moveTo(sx + 0.2 * h, neck - 0.2 * h);
      ctx.lineTo(sx + 0.24 * h, neck - 0.55 * h);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(sx + 0.24 * h, neck - 0.6 * h, 0.07 * h, 0, TAU);
      ctx.fill();
      break;
    }
    case 'guide':
    case 'parader': {
      const big = p.kind === 'guide';
      const px = sx + 0.15 * h;
      const top = neck - (big ? 0.8 : 0.55) * h;
      ctx.beginPath();
      ctx.moveTo(px, neck + 0.25 * h);
      ctx.lineTo(px, top);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(px, top);
      ctx.lineTo(px + (big ? 0.42 : 0.3) * h, top + 0.12 * h);
      ctx.lineTo(px, top + 0.26 * h);
      ctx.closePath();
      ctx.fill();
      if (p.kind === 'parader') hatPath(ctx, sx, sy, h, bob);
      break;
    }
    case 'tourist': {
      hatPath(ctx, sx, sy, h, bob);
      ctx.fill();
      ctx.fillRect(sx - 0.08 * h, neck + 0.06 * h, 0.16 * h, 0.11 * h);
      break;
    }
    default:
      break;
  }
}

/** Draws one figure (any kind) individually. */
export function drawFigure(ctx: CanvasRenderingContext2D, c: Cam, p: Person, sx: number, sy: number, pose: Pose, dir = 1, t = 0, alpha = 1) {
  const h = c.S * p.scale;
  const moving = p.moving;
  ctx.save();
  if (alpha < 1) ctx.globalAlpha = alpha;
  ctx.strokeStyle = c.ink;
  ctx.fillStyle = c.ink;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(1.3, 0.17 * h);
  ctx.beginPath();
  let bob = figureLines(ctx, sx, sy, h, p.phase, moving, pose, dir);
  if (p.kind === 'group') {
    const ch = h * 0.62;
    const cx = sx + 0.46 * h;
    figureLines(ctx, cx, sy, ch, p.phase + 1, moving, moving ? 'walk' : 'stand', dir);
    ctx.moveTo(sx + 0.15 * h, sy - 0.74 * h - bob + 0.25 * h);
    ctx.lineTo(cx - 0.12 * h, sy - 0.74 * ch - bob + 0.2 * h);
  }
  ctx.stroke();
  ctx.beginPath();
  headPath(ctx, sx, sy, h, bob);
  if (p.kind === 'group') headPath(ctx, sx + 0.46 * h, sy, h * 0.62, bob);
  ctx.fill();
  if (p.kind === 'normal' && p.variant === 1 || p.kind === 'normal' && p.variant === 3) {
    ctx.beginPath();
    if (p.variant === 1) hatPath(ctx, sx, sy, h, bob);
    else skirtPath(ctx, sx, sy, h, bob);
    ctx.fill();
  } else if (p.kind === 'normal' && p.variant === 2) {
    ctx.beginPath();
    bagPath(ctx, sx, sy, h, bob);
    ctx.stroke();
  }
  specialDecor(ctx, c, p, sx, sy, h, bob, t);
  ctx.restore();
}

/** Draws a static simple figure (shopkeeper). */
export function drawStaticFigure(ctx: CanvasRenderingContext2D, c: Cam, x: number, y: number, scale: number) {
  const sx = sxp(c, x, y);
  const sy = syp(c, x, y, 0);
  const h = c.S * scale;
  ctx.strokeStyle = c.ink;
  ctx.fillStyle = c.ink;
  ctx.lineWidth = Math.max(1.3, 0.17 * h);
  ctx.beginPath();
  const bob = figureLines(ctx, sx, sy, h, 0, false, 'stand', 1);
  ctx.stroke();
  ctx.beginPath();
  headPath(ctx, sx, sy, h, bob);
  ctx.fill();
}

export interface CrowdEntry {
  p: Person;
  sx: number;
  sy: number;
}

/** Draws many queue people with batched strokes and distance-based detail (LOD). */
export function drawCrowd(ctx: CanvasRenderingContext2D, c: Cam, entries: CrowdEntry[], t: number) {
  const nearA: CrowdEntry[] = [];
  const nearC: CrowdEntry[] = [];
  const mid: CrowdEntry[] = [];
  const far: CrowdEntry[] = [];
  const specials: CrowdEntry[] = [];
  for (const e of entries) {
    const p = e.p;
    if (p.alpha < 1 || (p.kind !== 'normal' && p.kind !== 'child')) specials.push(e);
    else if (p.x < 7.6) {
      if (p.scale < 1) nearC.push(e);
      else nearA.push(e);
    } else if (p.x < 14) mid.push(e);
    else far.push(e);
  }
  const bob = (e: CrowdEntry, h: number) => (e.p.moving ? Math.abs(Math.sin(e.p.phase)) * 0.045 * h : 0);

  if (far.length > 0) {
    const h = c.S * 0.82;
    ctx.strokeStyle = inkA(c, 0.62);
    ctx.fillStyle = inkA(c, 0.62);
    ctx.lineWidth = Math.max(1, 0.14 * h);
    ctx.beginPath();
    for (const e of far) {
      ctx.moveTo(e.sx, e.sy);
      ctx.lineTo(e.sx, e.sy - 0.62 * h);
      ctx.moveTo(e.sx - 0.11 * h, e.sy);
      ctx.lineTo(e.sx + 0.11 * h, e.sy);
    }
    ctx.stroke();
    ctx.beginPath();
    for (const e of far) {
      const b = bob(e, h);
      ctx.moveTo(e.sx + 0.11 * h, e.sy - 0.78 * h - b);
      ctx.arc(e.sx, e.sy - 0.78 * h - b, 0.11 * h, 0, TAU);
    }
    ctx.fill();
  }

  if (mid.length > 0) {
    const h = c.S * 0.9;
    ctx.strokeStyle = inkA(c, 0.8);
    ctx.fillStyle = inkA(c, 0.8);
    ctx.lineWidth = Math.max(1.1, 0.15 * h);
    ctx.beginPath();
    for (const e of mid) {
      const b = bob(e, h);
      ctx.moveTo(e.sx, e.sy);
      ctx.lineTo(e.sx, e.sy - 0.7 * h - b);
      ctx.moveTo(e.sx - 0.12 * h, e.sy);
      ctx.lineTo(e.sx + 0.12 * h, e.sy);
      ctx.moveTo(e.sx, e.sy - 0.5 * h - b);
      ctx.lineTo(e.sx - 0.15 * h, e.sy - 0.22 * h - b);
      ctx.moveTo(e.sx, e.sy - 0.5 * h - b);
      ctx.lineTo(e.sx + 0.15 * h, e.sy - 0.22 * h - b);
    }
    ctx.stroke();
    ctx.beginPath();
    for (const e of mid) {
      const b = bob(e, h);
      ctx.moveTo(e.sx + 0.11 * h, e.sy - 0.82 * h - b);
      ctx.arc(e.sx, e.sy - 0.82 * h - b, 0.11 * h, 0, TAU);
    }
    ctx.fill();
  }

  const drawPlain = (list: CrowdEntry[], scale: number) => {
    if (list.length === 0) return;
    const h = c.S * scale;
    ctx.beginPath();
    for (const e of list) {
      ctx.moveTo(e.sx + h * 0.2, e.sy + 0.6);
      ctx.ellipse(e.sx, e.sy + 0.6, h * 0.22, h * 0.075, 0, 0, TAU);
    }
    ctx.fillStyle = inkA(c, 0.08);
    ctx.fill();
    ctx.strokeStyle = c.ink;
    ctx.fillStyle = c.ink;
    ctx.lineWidth = Math.max(1.2, 0.17 * h);
    ctx.beginPath();
    for (const e of list) figureLines(ctx, e.sx, e.sy, h, e.p.phase, e.p.moving, e.p.moving ? 'walk' : 'stand', 1);
    ctx.stroke();
    ctx.beginPath();
    for (const e of list) headPath(ctx, e.sx, e.sy, h, bob(e, h));
    ctx.fill();
    if (scale === 1) {
      ctx.beginPath();
      for (const e of list) {
        if (e.p.variant === 1) hatPath(ctx, e.sx, e.sy, h, bob(e, h));
        else if (e.p.variant === 3) skirtPath(ctx, e.sx, e.sy, h, bob(e, h));
      }
      ctx.fill();
      ctx.beginPath();
      for (const e of list) {
        if (e.p.variant === 2) bagPath(ctx, e.sx, e.sy, h, bob(e, h));
      }
      ctx.lineWidth = Math.max(1, 0.05 * h);
      ctx.stroke();
    }
  };
  drawPlain(nearA, 1);
  drawPlain(nearC, 0.66);
  for (const e of specials) {
    const p = e.p;
    const pose: Pose = (p.kind === 'fan' || p.kind === 'idol' || p.kind === 'parader') && !p.moving ? 'cheer' : p.moving ? 'walk' : 'stand';
    drawFigure(ctx, c, p, e.sx, e.sy, pose, 1, t + p.phase, p.alpha);
  }
}

export function drawFlung(ctx: CanvasRenderingContext2D, c: Cam, p: Person) {
  const sx = sxp(c, p.x, p.y);
  const sy = syp(c, p.x, p.y, p.z);
  const h = c.S * p.scale;
  ctx.save();
  ctx.translate(sx, sy - 0.5 * h);
  ctx.rotate(p.rot);
  ctx.strokeStyle = c.ink;
  ctx.fillStyle = c.ink;
  ctx.lineWidth = Math.max(1.3, 0.17 * h);
  ctx.beginPath();
  figureLines(ctx, 0, 0.5 * h, h, 0, false, 'flail', 1);
  ctx.stroke();
  ctx.beginPath();
  headPath(ctx, 0, 0.5 * h, h, 0);
  ctx.fill();
  ctx.restore();
  // speed streaks tracing the flight
  ctx.strokeStyle = inkA(c, Math.min(0.55, 0.12 + p.t * 0.6));
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let i = 1; i <= 3; i++) {
    const k = i * 0.05;
    const tx = sx - p.vx * c.S * k;
    const ty = sy - (-p.vz * 0.8 + p.vx + p.vy) * c.S * k;
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx - p.vx * c.S * 0.03, ty + 0.12 * h);
  }
  ctx.stroke();
  // shadow on the ground
  ctx.beginPath();
  ctx.ellipse(sx, syp(c, p.x, p.y, 0), 0.16 * h, 0.07 * h, 0, 0, TAU);
  ctx.fillStyle = inkA(c, 0.18);
  ctx.fill();
}

export function drawStunned(ctx: CanvasRenderingContext2D, c: Cam, p: Person, t: number) {
  const sx = sxp(c, p.x, p.y);
  const sy = syp(c, p.x, p.y, 0);
  const h = c.S * p.scale;
  ctx.save();
  ctx.translate(sx, sy - 0.14 * h);
  ctx.rotate(p.spinDir > 0 ? Math.PI / 2 : -Math.PI / 2);
  ctx.strokeStyle = c.ink;
  ctx.fillStyle = c.ink;
  ctx.lineWidth = Math.max(1.3, 0.17 * h);
  ctx.beginPath();
  figureLines(ctx, 0, 0.5 * h, h, 0, false, 'stand', 1);
  ctx.stroke();
  ctx.beginPath();
  headPath(ctx, 0, 0.5 * h, h, 0);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = c.ink;
  for (let i = 0; i < 3; i++) {
    const a = t * 5 + (i * TAU) / 3;
    starPath(ctx, sx + Math.cos(a) * 0.35 * h, sy - 0.55 * h + Math.sin(a) * 0.12 * h, 0.09 * h, a);
    ctx.fill();
  }
}

export function drawParachutist(ctx: CanvasRenderingContext2D, c: Cam, p: Person, t: number) {
  const sx = sxp(c, p.x, p.y);
  const sy = syp(c, p.x, p.y, p.z);
  const h = c.S * p.scale;
  const sway = Math.sin(t * 2 + p.phase) * 0.08 * h;
  ctx.strokeStyle = c.ink;
  ctx.lineWidth = Math.max(1, 0.04 * h);
  ctx.beginPath();
  const top = sy - 1.9 * h + sway;
  ctx.moveTo(sx - 0.75 * h, top + 0.1 * h);
  ctx.lineTo(sx - 0.1 * h, sy - 0.75 * h);
  ctx.moveTo(sx + 0.75 * h, top + 0.1 * h);
  ctx.lineTo(sx + 0.1 * h, sy - 0.75 * h);
  ctx.moveTo(sx - 0.35 * h, top - 0.15 * h);
  ctx.lineTo(sx - 0.05 * h, sy - 0.75 * h);
  ctx.moveTo(sx + 0.35 * h, top - 0.15 * h);
  ctx.lineTo(sx + 0.05 * h, sy - 0.75 * h);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(sx + sway, top, 0.85 * h, 0.32 * h, 0, Math.PI, TAU);
  ctx.closePath();
  ctx.fillStyle = inkA(c, 0.18);
  ctx.fill();
  ctx.strokeStyle = c.ink;
  ctx.lineWidth = Math.max(1.2, 0.06 * h);
  ctx.stroke();
  const fake: Person = { ...p, moving: false };
  drawFigure(ctx, c, fake, sx, sy, 'stand', 1, t, 1);
  // ground shadow
  ctx.beginPath();
  ctx.ellipse(sxp(c, p.x, p.y), syp(c, p.x, p.y, 0), 0.22 * h, 0.09 * h, 0, 0, TAU);
  ctx.fillStyle = inkA(c, 0.16);
  ctx.fill();
}

export function drawVehicle(ctx: CanvasRenderingContext2D, c: Cam, v: Vehicle) {
  const cars = v.cars;
  const gap = 0.3;
  const total = cars * v.len + (cars - 1) * gap;
  for (let i = 0; i < cars; i++) {
    const x0 = v.x - total / 2 + i * (v.len + gap);
    const x1 = x0 + v.len;
    const y0 = v.y - v.w / 2;
    const y1 = v.y + v.w / 2;
    const h = v.h;
    const st = inkA(c, 0.85);
    isoBoxLocal(ctx, c, x0, x1, y0, y1, 0.35, h, c.paper, inkA(c, 0.07), inkA(c, 0.15), st);
    // window strip (side facing camera)
    polyLocal(ctx, c, [[x0 + 0.2, y1, h - 0.9], [x1 - 0.2, y1, h - 0.9], [x1 - 0.2, y1, h - 0.3], [x0 + 0.2, y1, h - 0.3]], inkA(c, 0.32), st, 1);
    ctx.strokeStyle = st;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let wx = x0 + 1.1; wx < x1 - 0.5; wx += 0.95) {
      ctx.moveTo(sxp(c, wx, y1), syp(c, wx, y1, h - 0.9));
      ctx.lineTo(sxp(c, wx, y1), syp(c, wx, y1, h - 0.3));
    }
    ctx.stroke();
    // door
    polyLocal(ctx, c, [[x1 - 1.1, y1, 0.5], [x1 - 0.4, y1, 0.5], [x1 - 0.4, y1, h - 0.3], [x1 - 1.1, y1, h - 0.3]], inkA(c, 0.12), st, 1);
    // windshield (front)
    polyLocal(ctx, c, [[x1, y0 + 0.2, 1.0], [x1, y1 - 0.2, 1.0], [x1, y1 - 0.2, h - 0.35], [x1, y0 + 0.2, h - 0.35]], inkA(c, 0.32), st, 1);
    // destination sign
    polyLocal(ctx, c, [[x1, y0 + 0.3, h - 0.28], [x1, y1 - 0.3, h - 0.28], [x1, y1 - 0.3, h - 0.08], [x1, y0 + 0.3, h - 0.08]], inkA(c, 0.8));
    // wheels
    ctx.fillStyle = inkA(c, 0.9);
    for (const wx of [x0 + 0.8, x1 - 0.8]) {
      ctx.beginPath();
      ctx.ellipse(sxp(c, wx, y1), syp(c, wx, y1, 0.3), 0.3 * c.S, 0.3 * c.S * 0.55, 0, 0, TAU);
      ctx.fill();
    }
    if (v.kind === 'tram') {
      ctx.strokeStyle = st;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(sxp(c, (x0 + x1) / 2 - 0.5, v.y), syp(c, (x0 + x1) / 2 - 0.5, v.y, h));
      ctx.lineTo(sxp(c, (x0 + x1) / 2, v.y), syp(c, (x0 + x1) / 2, v.y, h + 0.7));
      ctx.lineTo(sxp(c, (x0 + x1) / 2 + 0.5, v.y), syp(c, (x0 + x1) / 2 + 0.5, v.y, h));
      ctx.stroke();
    }
  }
  // ground shadow
  ctx.beginPath();
  ctx.moveTo(sxp(c, v.x - total / 2 - 0.2, v.y + v.w / 2 + 0.2), 0);
  polyLocal(ctx, c, [[v.x - total / 2 - 0.2, v.y - v.w / 2 - 0.2, 0], [v.x + total / 2 + 0.2, v.y - v.w / 2 - 0.2, 0], [v.x + total / 2 + 0.2, v.y + v.w / 2 + 0.2, 0], [v.x - total / 2 - 0.2, v.y + v.w / 2 + 0.2, 0]], inkA(c, 0.12));
}

function polyLocal(ctx: CanvasRenderingContext2D, c: Cam, pts: number[][], fill: string, stroke?: string, lw = 1) {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const x = sxp(c, p[0], p[1]);
    const y = syp(c, p[0], p[1], p[2]);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

function isoBoxLocal(ctx: CanvasRenderingContext2D, c: Cam, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, top: string, left: string, right: string, stroke: string) {
  polyLocal(ctx, c, [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], left, stroke, 1.2);
  polyLocal(ctx, c, [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], right, stroke, 1.2);
  polyLocal(ctx, c, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], top, stroke, 1.2);
}

export function drawActor(ctx: CanvasRenderingContext2D, c: Cam, a: Actor, t: number) {
  const sx = sxp(c, a.x, a.y);
  const sy = syp(c, a.x, a.y, 0);
  const S = c.S;
  ctx.save();
  ctx.strokeStyle = c.ink;
  ctx.fillStyle = c.ink;
  ctx.lineCap = 'round';
  if (a.kind === 'courier') {
    ctx.translate(sx, sy);
    ctx.scale(a.facing, 1);
    ctx.lineWidth = Math.max(1.5, 0.06 * S);
    const wheel = (x: number) => {
      ctx.beginPath();
      ctx.arc(x, -0.3 * S, 0.3 * S, 0, TAU);
      ctx.stroke();
    };
    wheel(-0.5 * S);
    wheel(0.55 * S);
    ctx.beginPath();
    ctx.moveTo(-0.5 * S, -0.3 * S);
    ctx.lineTo(-0.1 * S, -0.3 * S);
    ctx.lineTo(-0.3 * S, -0.8 * S);
    ctx.lineTo(0.3 * S, -0.8 * S);
    ctx.lineTo(0.55 * S, -0.3 * S);
    ctx.moveTo(-0.1 * S, -0.3 * S);
    ctx.lineTo(0.3 * S, -0.8 * S);
    ctx.moveTo(0.3 * S, -0.8 * S);
    ctx.lineTo(0.42 * S, -0.95 * S);
    ctx.stroke();
    ctx.fillRect(-0.5 * S, -1.15 * S, 0.28 * S, 0.32 * S);
    const rider: Person = {
      id: 0,
      kind: 'normal',
      variant: 1,
      value: 0,
      feeMul: 1,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      state: 'queue',
      tx: 0,
      ty: 0,
      speed: 0,
      phase: 0,
      moving: false,
      comp: 0,
      rel: 0,
      rad: 0,
      t: 0,
      rot: 0,
      alpha: 1,
      scale: 0.9,
      groupSize: 1,
      spinDir: 1,
      jx: 0,
      jy: 0,
      portal: 0,
      exitStage: 0,
      inside: false,
    };
    ctx.restore();
    ctx.save();
    drawFigure(ctx, c, rider, sx + a.facing * -0.12 * S, sy - 0.55 * S, 'ride', a.facing, t);
    ctx.restore();
    return;
  }
  // robot
  const bx = a.x;
  const by = a.y;
  ctx.beginPath();
  ctx.ellipse(sxp(c, bx, by), syp(c, bx, by, 0), 0.6 * S, 0.24 * S, 0, 0, TAU);
  ctx.fillStyle = inkA(c, 0.85);
  ctx.fill();
  isoBoxLocal(ctx, c, bx - 0.45, bx + 0.45, by - 0.35, by + 0.35, 0.15, 1.0, c.paper, inkA(c, 0.1), inkA(c, 0.3), c.ink);
  isoBoxLocal(ctx, c, bx - 0.28, bx + 0.28, by - 0.25, by + 0.25, 1.0, 1.45, c.paper, inkA(c, 0.12), inkA(c, 0.32), c.ink);
  // visor on the +x face
  polyLocal(ctx, c, [[bx + 0.45, by - 0.18, 0.62], [bx + 0.45, by + 0.18, 0.62], [bx + 0.45, by + 0.18, 0.8], [bx + 0.45, by - 0.18, 0.8]], c.ink);
  // chest dial
  ctx.beginPath();
  ctx.arc(sxp(c, bx + 0.45, by), syp(c, bx + 0.45, by, 0.4), 0.07 * S, 0, TAU);
  ctx.strokeStyle = c.ink;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // antenna with blinking light
  ctx.beginPath();
  ctx.moveTo(sxp(c, bx, by), syp(c, bx, by, 1.45));
  ctx.lineTo(sxp(c, bx, by), syp(c, bx, by, 1.85));
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(sxp(c, bx, by), syp(c, bx, by, 1.9), 0.08 * S, 0, TAU);
  ctx.fillStyle = Math.sin(t * 12) > 0 ? c.ink : inkA(c, 0.3);
  ctx.fill();
  // arm with wrench
  const wave = a.phase === 'work' ? Math.sin(t * 14) * 0.25 : 0;
  ctx.beginPath();
  ctx.moveTo(sxp(c, bx + 0.45, by), syp(c, bx + 0.45, by, 0.7));
  ctx.lineTo(sxp(c, bx + 0.95, by - 0.3), syp(c, bx + 0.95, by - 0.3, 0.7 + wave));
  ctx.strokeStyle = c.ink;
  ctx.lineWidth = Math.max(2, 0.08 * S);
  ctx.stroke();
  ctx.restore();
}

export function drawPlane(ctx: CanvasRenderingContext2D, c: Cam, x: number, y: number) {
  const s = clamp(c.S / 28, 0.6, 1.6);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.strokeStyle = inkA(c, 0.35);
  ctx.setLineDash([6, 9]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-42, 0);
  ctx.lineTo(-220, 8);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = c.ink;
  ctx.beginPath();
  ctx.moveTo(6, -2);
  ctx.lineTo(22, -28);
  ctx.lineTo(30, -28);
  ctx.lineTo(16, -2);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(4, 2);
  ctx.lineTo(-16, 24);
  ctx.lineTo(-8, 24);
  ctx.lineTo(14, 2);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-30, -3);
  ctx.lineTo(-40, -18);
  ctx.lineTo(-33, -18);
  ctx.lineTo(-24, -3);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, 0, 36, 7, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = c.paper;
  for (let i = -22; i < 26; i += 7) {
    ctx.beginPath();
    ctx.arc(i, -1.5, 1.7, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

export function drawEffects(ctx: CanvasRenderingContext2D, c: Cam, g: Game) {
  const S = c.S;
  for (const q of g.particles) {
    const sx = sxp(c, q.x, q.y);
    const sy = syp(c, q.x, q.y, q.z);
    const k = q.t / q.life;
    const a = 1 - k;
    switch (q.kind) {
      case 'star':
        starPath(ctx, sx, sy, 0.17 * S * (1 - k * 0.5), q.t * 6);
        ctx.fillStyle = inkA(c, a);
        ctx.fill();
        break;
      case 'coin':
        ctx.beginPath();
        ctx.arc(sx, sy, 0.1 * S, 0, TAU);
        ctx.strokeStyle = inkA(c, a);
        ctx.lineWidth = 1.6;
        ctx.stroke();
        break;
      case 'dust':
        ctx.beginPath();
        ctx.arc(sx, sy, (0.1 + k * 0.28) * S, 0, TAU);
        ctx.fillStyle = inkA(c, 0.16 * a);
        ctx.fill();
        break;
      case 'spark':
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + q.vx * 0.08 * S, sy + (q.vy * 0.5 - q.vz) * 0.08 * S);
        ctx.strokeStyle = inkA(c, a);
        ctx.lineWidth = 2;
        ctx.stroke();
        break;
      case 'confetti':
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(q.t * 9);
        ctx.fillStyle = inkA(c, a);
        ctx.fillRect(-0.06 * S, -0.03 * S, 0.12 * S, 0.06 * S);
        ctx.restore();
        break;
      default:
        break;
    }
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const p of g.popups) {
    const k = p.t / p.life;
    const sx = sxp(c, p.x, p.y);
    const sy = syp(c, p.x, p.y, p.z) - k * 1.2 * S;
    const alpha = k < 0.55 ? 1 : 1 - (k - 0.55) / 0.45;
    const pop = p.kind === 'combo' || p.kind === 'vip' ? 1 + Math.max(0, 0.25 - p.t) * 2.2 : 1;
    ctx.font = `800 ${Math.round(p.size * pop)}px ${SANS}`;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 4;
    ctx.strokeStyle = c.paper;
    ctx.strokeText(p.text, sx, sy);
    ctx.fillStyle = c.ink;
    ctx.fillText(p.text, sx, sy);
    ctx.globalAlpha = 1;
  }
}

export function drawCombo(ctx: CanvasRenderingContext2D, c: Cam, g: Game) {
  if (g.combo < 2 || g.comboT <= 0) return;
  const x = c.cx + (Math.random() - 0.5) * Math.min(g.combo, 10) * 0.6;
  const y = syp(c, 0, 0, g.doorH + 2.4) + (Math.random() - 0.5) * Math.min(g.combo, 10) * 0.6;
  const size = 22 + Math.min(g.combo, 12) * 2.2;
  ctx.font = `900 ${size}px ${SERIF}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 6;
  ctx.strokeStyle = c.paper;
  ctx.strokeText(`COMBO ×${g.combo}`, x, y);
  ctx.fillStyle = c.ink;
  ctx.fillText(`COMBO ×${g.combo}`, x, y);
  const w = 90;
  const frac = clamp(g.comboT / 2, 0, 1);
  ctx.fillStyle = inkA(c, 0.25);
  ctx.fillRect(x - w / 2, y + size * 0.75, w, 4);
  ctx.fillStyle = c.ink;
  ctx.fillRect(x - w / 2, y + size * 0.75, w * frac, 4);
}

export function drawGuide(ctx: CanvasRenderingContext2D, c: Cam, g: Game) {
  if (!g.state.started) return;
  const S = c.S;
  const learning = g.state.tutorialStep === 'turn' || g.state.tutorialStep === 'admit';
  const accent = g.settings.theme === 'dark' ? '#e8a993' : '#8b4032';
  const t = g.reducedMotion ? 0 : g.time;
  if (learning || !g.spinEverUsed || g.pointer.active) {
    ctx.save();
    ctx.setLineDash([S * 0.35, S * 0.3]);
    ctx.lineDashOffset = -t * S * 0.9;
    ctx.strokeStyle = learning ? accent : inkA(c, 0.38 + 0.14 * Math.sin(t * 3));
    ctx.lineWidth = 2;
    for (const gate of learning ? g.portalLayout.slice(0, 1) : g.portalLayout) {
      groundEllipse(ctx, c, 0, gate.y, 0, gate.radius + 1.0);
      ctx.stroke();
    }
    if (learning) {
      const gate = g.portalLayout[0];
      const a = 1.15 + t * 1.4;
      const nodeX = sxp(c, Math.cos(a) * (gate.radius + 1), gate.y + Math.sin(a) * (gate.radius + 1));
      const nodeY = syp(c, Math.cos(a) * (gate.radius + 1), gate.y + Math.sin(a) * (gate.radius + 1), 0);
      ctx.beginPath();
      ctx.arc(nodeX, nodeY, 4, 0, TAU);
      ctx.fillStyle = accent;
      ctx.fill();
    }
    ctx.restore();
    if (!g.state.tutorialStep && !g.spinEverUsed && g.active && g.portals === 1 && c.W - g.viewport.inset > 620) {
      const x = Math.min(c.W - g.viewport.inset - 230, c.cx + (g.maxPortalRadius + 2.2) * Math.SQRT2 * 0.866 * S);
      const y = c.cy - 0.4 * S;
      ctx.font = `700 14px ${SANS}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = c.paper;
      ctx.fillStyle = c.ink;
      const lines = ['Maintenez le clic et dessinez', 'des cercles autour de la porte'];
      lines.forEach((t, i) => {
        ctx.strokeText(t, x, y + i * 19);
        ctx.fillText(t, x, y + i * 19);
      });
    }
  }
  if (g.pointer.active && g.trail.length > 2) {
    ctx.beginPath();
    g.trail.forEach((t, i) => (i === 0 ? ctx.moveTo(t.x, t.y) : ctx.lineTo(t.x, t.y)));
    ctx.strokeStyle = inkA(c, 0.45);
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  // speed gauge (right side of the door)
  if (g.portals > 1 || g.settings.overview) return;
  const r = g.maxPortalRadius + 0.55;
  const rx = r * Math.SQRT2 * 0.866 * S;
  const ry = r * Math.SQRT2 * 0.5 * S;
  const a0 = -1.15;
  const a1 = 1.15;
  ctx.lineWidth = 4;
  ctx.strokeStyle = inkA(c, 0.22);
  ctx.beginPath();
  ctx.ellipse(c.cx, c.cy, rx, ry, 0, a0, a1);
  ctx.stroke();
  const frac = clamp(Math.abs(g.omega) / g.handCap, 0, 1);
  const over = Math.abs(g.omega) > g.flingOmega;
  const ang = a0 + (a1 - a0) * frac;
  ctx.strokeStyle = c.ink;
  ctx.beginPath();
  ctx.ellipse(c.cx, c.cy, rx, ry, 0, a0, ang);
  ctx.stroke();
  const tAng = a0 + (a1 - a0) * clamp(g.flingOmega / g.handCap, 0, 1);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(c.cx + Math.cos(tAng) * (rx - 6), c.cy + Math.sin(tAng) * (ry - 6 * (ry / rx)));
  ctx.lineTo(c.cx + Math.cos(tAng) * (rx + 6), c.cy + Math.sin(tAng) * (ry + 6 * (ry / rx)));
  ctx.stroke();
  if (over) {
    ctx.font = `800 13px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = c.ink;
    const blink = Math.sin(g.time * 14) > 0;
    if (blink) {
      ctx.lineWidth = 4;
      ctx.strokeStyle = c.paper;
      ctx.strokeText('TROP VITE !', c.cx + rx * 0.85, c.cy - ry - 14);
      ctx.fillText('TROP VITE !', c.cx + rx * 0.85, c.cy - ry - 14);
    }
  }
}

import type { Game } from './engine';
import type { Person } from './types';
import { GAME_MONOGRAM, GAME_NAME } from './brand';
import { STAGES, clamp, fmt, type BladeId } from './constants';
import { palette } from './theme';
import { IX, IY, TAU, SERIF, SANS, type Cam, sxp, syp, inkA, polyFill, isoBox, groundEllipse, facadeTransform, line3 } from './cam';
import { portalNumber, type PortalLayout } from './portals';
import { drawApproach, drawApproachLights, drawPortalPlaque, drawRoofDetails } from './renderWorks';
import { drawPlazaPaving, drawFarPlazaProps, plazaProps } from './renderScenery';
import { drawFigure, drawCrowd, drawFlung, drawStunned, drawParachutist, drawVehicle, drawActor, drawPlane, drawEffects, drawGuide, drawStaticFigure, type CrowdEntry } from './renderEntities';

const BLADE_SHAPES: Record<BladeId, number[][][]> = {
  straight: [[[0, 0], [1, 0]]],
  scoop: [[[0, 0], [0.4, 0.3], [0.75, 0.32], [1, 0.1]]],
  impeller: [[[0, 0], [1, 0]], [[0.5, 0], [0.56, 0.34]], [[0.7, 0], [0.76, 0.34]], [[0.9, 0], [0.96, 0.34]]],
  spiral: [[[0, 0], [0.3, 0.12], [0.6, 0.4], [0.85, 0.8], [1, 1.25]]],
  turbine: [[[0, 0], [0.5, 0], [0.82, 0.16], [1, 0.45]]],
};

interface CacheCanvas {
  width: number;
  height: number;
  getContext(id: '2d'): CanvasRenderingContext2D | null;
}
interface StaticCache {
  key: string;
  a: CacheCanvas;
  b: CacheCanvas;
  actx: CanvasRenderingContext2D;
  bctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  dpr: number;
}
let staticCache: StaticCache | null = null;

function makeCanvas(w: number, h: number): CacheCanvas | null {
  try {
    if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h) as unknown as CacheCanvas;
    if (typeof document !== 'undefined') {
      const el = document.createElement('canvas');
      el.width = w;
      el.height = h;
      return el;
    }
    const Ctor = (globalThis as { Canvas?: new (w: number, h: number) => CacheCanvas }).Canvas;
    if (Ctor) return new Ctor(w, h);
  } catch {
    /* pas de cache disponible */
  }
  return null;
}

function cacheKey(g: Game, vp: { w: number; h: number; dpr: number; inset: number }, cx: number, cy: number, S: number): string {
  return [
    vp.w, vp.h, vp.dpr, vp.inset, Math.round(cx), Math.round(cy), S.toFixed(2),
    g.settings.theme, g.settings.brightness,
    g.stageIdx, g.portals, g.u.doorSize, g.state.portalRanks.join(','), g.u.promotion > 0 ? 1 : 0,
    g.u.fees > 0 ? 1 : 0, g.level, Math.round(g.levelProgress * 12), g.W.toFixed(2),
  ].join('|');
}

function buildCache(g: Game, vp: { w: number; h: number; dpr: number; inset: number }, c: Cam, key: string) {
  const w = Math.floor(vp.w * vp.dpr);
  const h = Math.floor(vp.h * vp.dpr);
  const reuse = staticCache?.w === w && staticCache.h === h ? staticCache : null;
  const a = reuse?.a ?? makeCanvas(w, h);
  const b = reuse?.b ?? makeCanvas(w, h);
  if (!a || !b) return;
  const actx = a.getContext('2d');
  const bctx = b.getContext('2d');
  if (!actx || !bctx) return;
  for (const cc of [actx, bctx]) {
    cc.setTransform(vp.dpr, 0, 0, vp.dpr, 0, 0);
    cc.clearRect(0, 0, vp.w, vp.h);
    cc.lineJoin = 'round';
    cc.lineCap = 'round';
  }
  drawGround(actx, c, g);
  drawBackground(actx, c, g);
  drawFarPlazaProps(actx, c, g);
  drawBuilding(actx, c, g);
  drawFacade(bctx, c, g);
  staticCache = { key, a, b, actx, bctx, w, h, dpr: vp.dpr };
}

export function renderGame(ctx: CanvasRenderingContext2D, g: Game) {
  const vp = g.viewport;
  ctx.setTransform(vp.dpr, 0, 0, vp.dpr, 0, 0);
  const pal = palette(g.settings.theme, g.settings.brightness);
  const availW = Math.max(240, vp.w - vp.inset);
  const { W, D, H } = buildingDims(g);
  const gates = g.portalLayout;
  const intro = !g.state.started;
  const introWide = intro && availW > 760;
  const drawer = (vp.bottomInset ?? 0) > 80;
  const sceneH = Math.max(220, vp.h - (vp.bottomInset ?? 0));
  const overview = !intro && (g.settings.overview || (drawer && H < 15));
  const xMin = -(D + W + 0.8) * IX;
  const xMax = Math.max(W + 4.1, ...gates.map((gate) => gate.end - gate.y + gate.halfWidth + 1)) * IX;
  const yMin = Math.min(-(D + W) * IY - H - 0.5, (-D + 2.7) * IY - H - 5.5 - g.stageIdx);
  const yMax = Math.max(W + 9, ...gates.map((gate) => gate.end + gate.y + gate.halfWidth + 1)) * IY;
  const top = drawer ? 72 : 82;
  const bottom = drawer ? 22 : vp.w < 1024 ? 68 : 48;
  const widthFit = (availW * (introWide ? 0.57 : 1) - (availW < 520 ? 30 : 60)) / (xMax - xMin);
  const heightFit = (sceneH - top - bottom) / (yMax - yMin);
  const S = clamp(Math.min(widthFit, overview ? heightFit : sceneH / (drawer ? 23 : 27.5)), 3, 50);
  const cx = availW * (introWide ? 0.71 : 0.5) - (xMin + xMax) * S / 2;
  const focusY = (H < 15 ? Math.max(sceneH * 0.58, 71 - yMin * S) : sceneH * 0.58);
  const cy = intro ? sceneH * (introWide ? 0.67 : 0.81) : overview
    ? (top + sceneH - bottom - (yMin + yMax) * S) / 2
    : Math.max(sceneH * 0.41, Math.min(focusY, sceneH - bottom - yMax * S));
  g.doorScreen.x = cx;
  g.doorScreen.y = cy;
  g.S = S;
  const c: Cam = { S, cx, cy, W: vp.w, H: vp.h, ink: pal.ink, paper: pal.paper, inkRGB: pal.inkRGB };
  ctx.fillStyle = pal.paper;
  ctx.fillRect(0, 0, vp.w, vp.h);
  ctx.save();
  ctx.translate(g.shakeX, g.shakeY);
  if (g.cameraPulse > 0 && !g.reducedMotion) {
    const k = 1 + 0.022 * g.cameraPulse;
    ctx.translate(c.cx, syp(c, 0, 0, g.doorH * 0.5));
    ctx.scale(k, k);
    ctx.translate(-c.cx, -syp(c, 0, 0, g.doorH * 0.5));
  }
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  drawSky(ctx, c, g);
  const key = cacheKey(g, vp, cx, cy, S);
  if (!staticCache || staticCache.key !== key || staticCache.w !== Math.floor(vp.w * vp.dpr) || staticCache.h !== Math.floor(vp.h * vp.dpr)) {
    buildCache(g, vp, c, key);
  }
  if (staticCache?.key === key) {
    ctx.drawImage(staticCache.a as unknown as CanvasImageSource, 0, 0, vp.w, vp.h);
    drawDoorLayer(ctx, c, g, 'back');
    ctx.drawImage(staticCache.b as unknown as CanvasImageSource, 0, 0, vp.w, vp.h);
  } else {
    drawGround(ctx, c, g);
    drawBackground(ctx, c, g);
    drawFarPlazaProps(ctx, c, g);
    drawBuilding(ctx, c, g);
    drawDoorLayer(ctx, c, g, 'back');
    drawFacade(ctx, c, g);
  }
  drawApproachLights(ctx, c, gates, g.reducedMotion ? 0 : g.time, !!g.jam);
  drawFlywheel(ctx, c, g);
  drawDoorLayer(ctx, c, g, 'front');
  drawEntities(ctx, c, g);
  drawOverlays(ctx, c, g);
  drawLevelBanner(ctx, c, g);
  ctx.restore();
  drawComboVignette(ctx, c, g);
  if (g.flash > 0) {
    ctx.globalAlpha = Math.min(0.32, g.flash * 0.3);
    ctx.fillStyle = c.ink;
    ctx.fillRect(0, 0, vp.w, vp.h);
    ctx.globalAlpha = 1;
  }
  if (g.settings.theme === 'light') {
    const vg = ctx.createRadialGradient(vp.w * 0.5, vp.h * 0.45, Math.min(vp.w, vp.h) * 0.35, vp.w * 0.5, vp.h * 0.45, Math.max(vp.w, vp.h) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, inkA(c, 0.09));
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, vp.w, vp.h);
  }
}

function drawSky(ctx: CanvasRenderingContext2D, c: Cam, g: Game) {
  const motion = g.reducedMotion ? 0 : 1;
  const sx = c.W * 0.82;
  const sy = c.H * 0.2;
  ctx.beginPath();
  ctx.arc(sx, sy, c.S * 1.35, 0, TAU);
  ctx.strokeStyle = inkA(c, 0.12);
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(sx, sy, c.S * 1.05, 0, TAU);
  ctx.fillStyle = inkA(c, 0.035);
  ctx.fill();
  for (let i = 0; i < 3; i++) {
    const speed = 0.006 + i * 0.0025;
    const x = ((g.time * motion * c.W * speed + 108 + i * c.W * 0.42) % (c.W + 460)) - 230;
    const y = c.H * (0.12 + i * 0.06);
    const s2 = c.S * (0.85 + i * 0.3);
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.moveTo(-1.35 * s2, 0.35 * s2);
    ctx.bezierCurveTo(-1.75 * s2, -0.17 * s2, -1.08 * s2, -0.62 * s2, -0.64 * s2, -0.42 * s2);
    ctx.bezierCurveTo(-0.39 * s2, -1.15 * s2, 0.47 * s2, -1.1 * s2, 0.63 * s2, -0.54 * s2);
    ctx.bezierCurveTo(1.02 * s2, -0.71 * s2, 1.46 * s2, -0.32 * s2, 1.34 * s2, -0.08 * s2);
    ctx.bezierCurveTo(1.9 * s2, -0.08 * s2, 1.77 * s2, 0.4 * s2, 1.19 * s2, 0.4 * s2);
    ctx.lineTo(-1.35 * s2, 0.35 * s2);
    ctx.closePath();
    ctx.fillStyle = inkA(c, 0.035);
    ctx.fill();
    ctx.strokeStyle = inkA(c, 0.13);
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }
  for (let i = 0; i < 3; i++) {
    const bx = ((g.time * (14 + i * 3) * motion + i * c.W * 0.45 + 120) % (c.W + 260)) - 130;
    const by = c.H * 0.3 + i * 22 + Math.sin(g.time * 0.8 + i) * 7 * motion;
    const w = 5 + i * 1.6;
    const flap = Math.sin(g.time * 7 + i * 1.7) * 0.45;
    ctx.strokeStyle = inkA(c, 0.4);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(bx - w, by + flap * w);
    ctx.quadraticCurveTo(bx - w * 0.45, by - w * 0.35, bx, by + 1);
    ctx.quadraticCurveTo(bx + w * 0.45, by - w * 0.35, bx + w, by + flap * w);
    ctx.stroke();
  }
}

function drawComboVignette(ctx: CanvasRenderingContext2D, c: Cam, g: Game) {
  if (g.combo < 3 || g.comboT <= 0 || g.reducedMotion) return;
  const strength = Math.min(0.18, 0.035 + g.combo * 0.007);
  const vg = ctx.createRadialGradient(c.W * 0.5, c.H * 0.55, Math.min(c.W, c.H) * 0.4, c.W * 0.5, c.H * 0.55, Math.max(c.W, c.H) * 0.7);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, inkA(c, strength));
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, c.W, c.H);
}

function drawLevelBanner(ctx: CanvasRenderingContext2D, c: Cam, g: Game) {
  if (g.levelFx <= 0) return;
  const k = g.levelFx;
  const enter = Math.min(1, (1 - k) * 5.5);
  const alpha = k < 0.3 ? k / 0.3 : enter;
  const ease = 1 - Math.pow(1 - enter, 3);
  const w = Math.min(c.W * 0.62, 520);
  const h = 74;
  const x = c.W * 0.5 - w / 2 + (1 - ease) * -22;
  const y = 88 - (1 - ease) * 18;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.fillStyle = c.paper;
  ctx.strokeStyle = c.ink;
  ctx.lineWidth = 1.5;
  ctx.fillRect(x, y, w, h);
  ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = c.ink;
  ctx.fillRect(x, y, 6, h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `bold ${Math.round(Math.min(30, 82 / Math.max(6, String(g.level).length)))}px ${SERIF}`;
  ctx.fillText(`NIVEAU ${g.level}`, x + w * 0.28, y + 25);
  ctx.font = `600 15px ${SANS}`;
  ctx.fillText(STAGES[g.stageIdx].name.toUpperCase(), x + w * 0.72, y + 25);
  ctx.fillStyle = inkA(c, 0.16);
  ctx.fillRect(x + 22, y + 50, w - 44, 5);
  ctx.fillStyle = c.ink;
  ctx.fillRect(x + 22, y + 50, (w - 44) * g.levelProgress, 5);
  ctx.font = `600 11px ${SANS}`;
  ctx.textAlign = 'left';
  ctx.fillStyle = inkA(c, 0.7);
  ctx.fillText(`${Math.round(g.levelProgress * 100)} %`, x + 22, y + 64);
  ctx.textAlign = 'right';
  ctx.fillText(g.nextStage ? `PROCHAIN : ${g.nextStage.name.toUpperCase()}` : 'DERNIER NIVEAU', x + w - 22, y + 64);
  ctx.restore();
}

function buildingDims(g: Game) {
  const W = g.W;
  const R = g.maxPortalRadius;
  const D = g.buildingDepth;
  const H = g.buildingH;
  return { W, R, D, H };
}

function drawGround(ctx: CanvasRenderingContext2D, c: Cam, g: Game) {
  const W = g.W;
  ctx.strokeStyle = inkA(c, 0.07);
  ctx.lineWidth = 1;
  ctx.beginPath();
  const y0 = -W - 6;
  const y1 = W + 3.6;
  for (let x = 0; x <= 52; x += 2) {
    ctx.moveTo(sxp(c, x, y0), syp(c, x, y0, 0));
    ctx.lineTo(sxp(c, x, y1), syp(c, x, y1, 0));
  }
  for (let y = y0; y <= y1; y += 2) {
    ctx.moveTo(sxp(c, 0, y), syp(c, 0, y, 0));
    ctx.lineTo(sxp(c, 52, y), syp(c, 52, y, 0));
  }
  ctx.stroke();
  // far kerb
  ctx.strokeStyle = inkA(c, 0.35);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(sxp(c, 0, -W - 0.4), syp(c, 0, -W - 0.4, 0));
  ctx.lineTo(sxp(c, 52, -W - 0.4), syp(c, 52, -W - 0.4, 0));
  ctx.stroke();
  // road
  const ry0 = W + 4;
  const ry1 = W + 7.2;
  polyFill(ctx, c, [[-42, ry0, 0], [64, ry0, 0], [64, ry1, 0], [-42, ry1, 0]], inkA(c, 0.09));
  ctx.strokeStyle = inkA(c, 0.5);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(sxp(c, -42, ry0), syp(c, -42, ry0, 0));
  ctx.lineTo(sxp(c, 64, ry0), syp(c, 64, ry0, 0));
  ctx.moveTo(sxp(c, -42, ry1), syp(c, -42, ry1, 0));
  ctx.lineTo(sxp(c, 64, ry1), syp(c, 64, ry1, 0));
  ctx.stroke();
  ctx.setLineDash([c.S * 0.9, c.S * 0.9]);
  ctx.strokeStyle = inkA(c, 0.35);
  ctx.lineWidth = 2;
  const my = W + 5.6;
  ctx.beginPath();
  ctx.moveTo(sxp(c, -42, my), syp(c, -42, my, 0));
  ctx.lineTo(sxp(c, 64, my), syp(c, 64, my, 0));
  ctx.stroke();
  ctx.setLineDash([]);
  // tram rails appear with the tram unlock
  if (g.state.humanityIn >= 30000) {
    ctx.strokeStyle = inkA(c, 0.3);
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (const ry of [W + 4.9, W + 6.3]) {
      ctx.moveTo(sxp(c, -42, ry), syp(c, -42, ry, 0));
      ctx.lineTo(sxp(c, 64, ry), syp(c, 64, ry, 0));
    }
    ctx.stroke();
  }
  // crosswalk and manhole cover
  const roadY = W + 4;
  for (let i = 0; i < 5; i++) {
    polyFill(ctx, c, [[20 + i * 1.1, roadY + 0.35, 0.005], [20.6 + i * 1.1, roadY + 0.35, 0.005], [20.6 + i * 1.1, roadY + 2.8, 0.005], [20 + i * 1.1, roadY + 2.8, 0.005]], inkA(c, 0.22));
  }
  groundEllipse(ctx, c, 6.5, W + 1.5, 0.006, 0.55);
  ctx.strokeStyle = inkA(c, 0.32);
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.beginPath();
  for (let i = -2; i <= 2; i++) {
    ctx.moveTo(sxp(c, 6.5 + i * 0.18, W + 1.5 - 0.18), syp(c, 6.5 + i * 0.18, W + 1.5 - 0.18, 0.01));
    ctx.lineTo(sxp(c, 6.5 + i * 0.18, W + 1.5 + 0.18), syp(c, 6.5 + i * 0.18, W + 1.5 + 0.18, 0.01));
  }
  ctx.stroke();
  drawPlazaPaving(ctx, c, g);
  for (const gate of g.portalLayout) drawApproach(ctx, c, gate);
}

interface BBox {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  h: number;
}

function pseudo(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function drawBackground(ctx: CanvasRenderingContext2D, c: Cam, g: Game) {
  const st = g.stageIdx;
  const { W, D, H } = buildingDims(g);
  const count = Math.min(20, 4 + st * 2);
  const boxes: BBox[] = [];
  for (let i = 0; i < count; i++) {
    const far = i % 3 === 0;
    const bw = 2.4 + pseudo(i * 3.1 + st) * 2.6;
    const bd = 2.4 + pseudo(i * 7.7 + st) * 2.6;
    const bh = (far ? 12 : 7) + pseudo(i * 5.3 + st * 2) * (6 + st * 3.1) + st * 1.2;
    const bx = -D - 6 - i * 3.7 - pseudo(i * 9.1) * 2;
    const by = -W - 2 - pseudo(i * 2.3) * 7 - (far ? 5 : 0);
    boxes.push({ x0: bx - bw, x1: bx, y0: by - bd, y1: by, h: bh });
  }
  // a denser second skyline behind the shop for the later levels
  if (st >= 5) {
    for (let i = 0; i < Math.min(12, st); i++) {
      const bw = 3 + pseudo(i * 4.2) * 3;
      const bh = 18 + pseudo(i * 6.8) * (10 + st * 4);
      boxes.push({ x0: -D - 34 - i * 5.2, x1: -D - 34 - i * 5.2 + bw, y0: -W - 16, y1: -W - 16 + bw, h: bh });
    }
  }
  if (st >= 4) {
    const tall = Math.max(30, H * 0.92);
    const tx0 = -D - 21;
    const tx1 = -D - 13;
    const ty0 = -W - 5;
    const ty1 = -W + 4;
    isoBox(ctx, c, tx0, tx1, ty0, ty1, 0, tall, c.paper, inkA(c, 0.05), inkA(c, 0.13), inkA(c, 0.8), 1.2);
    for (let z = 3; z < tall - 2; z += 3.1) {
      for (let y = ty0 + 0.8; y < ty1 - 0.8; y += 1.6) {
        polyFill(ctx, c, [[tx1, y, z], [tx1, y + 0.9, z], [tx1, y + 0.9, z + 1.7], [tx1, y, z + 1.7]], inkA(c, 0.2));
      }
    }
    const bz = Math.min(H * 0.52, 24 + st * 1.6);
    isoBox(ctx, c, tx1, -D, ty0 + 3, ty0 + 5, bz, bz + 2.6, c.paper, inkA(c, 0.12), inkA(c, 0.28), inkA(c, 0.82), 1.3);
    for (let x = tx1 + 1; x < -D - 0.6; x += 1.5) {
      polyFill(ctx, c, [[x, ty0 + 5, bz + 0.45], [x + 0.9, ty0 + 5, bz + 0.45], [x + 0.9, ty0 + 5, bz + 2.1], [x, ty0 + 5, bz + 2.1]], inkA(c, 0.4), inkA(c, 0.7), 0.8);
    }
  }
  boxes.sort((p, q) => p.x1 + p.y1 - (q.x1 + q.y1));
  for (const b of boxes) {
    isoBox(ctx, c, b.x0, b.x1, b.y0, b.y1, 0, b.h, c.paper, inkA(c, 0.05), inkA(c, 0.12), inkA(c, 0.72), 1.1);
    const step = st >= 8 ? 1.9 : 2.4;
    for (let z = 1.4; z + 1.1 < b.h; z += step) {
      for (let y = b.y0 + 0.5; y + 0.6 < b.y1; y += 1.3) {
        polyFill(ctx, c, [[b.x1, y, z], [b.x1, y + 0.6, z], [b.x1, y + 0.6, z + 1.1], [b.x1, y, z + 1.1]], inkA(c, 0.24));
      }
      for (let x = b.x0 + 0.5; x + 0.6 < b.x1; x += 1.3) {
        polyFill(ctx, c, [[x, b.y1, z], [x + 0.6, b.y1, z], [x + 0.6, b.y1, z + 1.1], [x, b.y1, z + 1.1]], inkA(c, 0.13));
      }
    }
    if (b.h > 13) {
      const mx = (b.x0 + b.x1) / 2;
      const my = (b.y0 + b.y1) / 2;
      polyFill(ctx, c, [[mx - 0.08, my, b.h], [mx + 0.08, my, b.h], [mx + 0.08, my, b.h + 2.2], [mx - 0.08, my, b.h + 2.2]], inkA(c, 0.65));
      ctx.beginPath();
      ctx.arc(sxp(c, mx, my), syp(c, mx, my, b.h + 2.25), 0.14 * c.S, 0, TAU);
      ctx.fillStyle = inkA(c, 0.55);
      ctx.fill();
    }
    // rooftop water tank / AC units on some towers
    if (pseudo(b.x0) > 0.55 && b.h > 12) {
      isoBox(ctx, c, b.x0 + 0.5, b.x0 + 1.6, b.y0 + 0.5, b.y0 + 1.5, b.h, b.h + 1.1, c.paper, inkA(c, 0.1), inkA(c, 0.2), inkA(c, 0.65), 1);
    }
  }
}

function drawBuilding(ctx: CanvasRenderingContext2D, c: Cam, g: Game) {
  const { W, D, H } = buildingDims(g);
  const st = inkA(c, 0.85);
  const Hd = g.maxPortalHeight + 0.3;
  const style = g.stageIdx <= 1 ? 0 : g.stageIdx <= 4 ? 1 : g.stageIdx <= 8 ? 2 : 3;
  const iH = Math.min(Math.max(Hd + 0.9, 4.1 + Math.min(g.stageIdx, 6) * 0.38), H - 1.4, 6.8);
  const iy0 = -W + 0.9;
  const iy1 = W - 0.9;
  const iD = -D + 0.3;
  const px = (n: number) => pseudo(n + g.stageIdx * 17.3);

  // ================= INTÉRIEUR =================
  // sol et carrelage
  polyFill(ctx, c, [[iD, iy0, 0], [-0.12, iy0, 0], [-0.12, iy1, 0], [iD, iy1, 0]], inkA(c, 0.2));
  const tile = 1.05;
  for (let x0 = iD; x0 < -0.1; x0 += tile) {
    for (let y0 = Math.ceil(iy0 / tile) * tile; y0 < iy1; y0 += tile) {
      if ((Math.round(x0 / tile) + Math.round(y0 / tile)) & 1) continue;
      polyFill(ctx, c, [[x0, y0, 0.004], [Math.min(-0.12, x0 + tile), y0, 0.004], [Math.min(-0.12, x0 + tile), Math.min(iy1, y0 + tile), 0.004], [x0, Math.min(iy1, y0 + tile), 0.004]], inkA(c, 0.05));
    }
  }
  // mur du fond
  polyFill(ctx, c, [[iD, iy0, 0], [iD, iy1, 0], [iD, iy1, iH], [iD, iy0, iH]], inkA(c, 0.3));
  polyFill(ctx, c, [[iD, iy0, 0], [iD, iy1, 0], [iD, iy1, 0.85], [iD, iy0, 0.85]], inkA(c, 0.42));
  for (let y = iy0 + 0.5; y < iy1; y += 1.3) {
    polyFill(ctx, c, [[iD + 0.01, y, 0.9], [iD + 0.01, y, iH], [iD + 0.01, y + 0.06, iH], [iD + 0.01, y + 0.06, 0.9]], inkA(c, 0.28));
  }
  // produits sur les étagères du fond
  for (const z of [1.15, 1.85, 2.55]) {
    if (z > iH - 0.6) break;
    polyFill(ctx, c, [[iD + 0.18, iy0 + 0.4, z], [iD + 0.18, iy1 - 0.4, z], [iD + 0.18, iy1 - 0.4, z + 0.07], [iD + 0.18, iy0 + 0.4, z + 0.07]], inkA(c, 0.85));
    for (let y = iy0 + 0.55; y < iy1 - 0.55; y += 0.44) {
      const hh = 0.16 + px(y * 3.1) * 0.2;
      polyFill(ctx, c, [[iD + 0.05, y, z + 0.07], [iD + 0.05, y + 0.24, z + 0.07], [iD + 0.05, y + 0.24, z + 0.07 + hh], [iD + 0.05, y, z + 0.07 + hh]], inkA(c, 0.45 + px(y) * 0.4));
    }
  }
  // affiches et horloge
  for (let i = 0; i < 3; i++) {
    const y = iy0 + 1.2 + i * ((iy1 - iy0 - 2.2) / 2.6);
    const z = iH - 1.35;
    polyFill(ctx, c, [[iD + 0.06, y, z], [iD + 0.06, y + 1.1, z], [iD + 0.06, y + 1.1, z + 1.0], [iD + 0.06, y, z + 1.0]], inkA(c, 0.07), inkA(c, 0.7), 1.2);
    ctx.beginPath();
    ctx.arc(sxp(c, iD + 0.07, y + 0.55), syp(c, iD + 0.07, y + 0.55, z + 0.58), 0.22 * c.S, 0, TAU);
    ctx.strokeStyle = inkA(c, 0.65);
    ctx.lineWidth = 1.2;
    ctx.stroke();
    polyFill(ctx, c, [[iD + 0.07, y + 0.2, z + 0.16], [iD + 0.07, y + 0.9, z + 0.16], [iD + 0.07, y + 0.9, z + 0.26], [iD + 0.07, y + 0.2, z + 0.26]], inkA(c, 0.5));
  }
  isoBox(ctx, c, iD + 0.02, iD + 0.1, -0.1, 0.8, iH - 0.9, iH - 0.2, c.paper, inkA(c, 0.1), inkA(c, 0.3), inkA(c, 0.8), 1);
  ctx.beginPath();
  ctx.arc(sxp(c, iD + 0.12, 0.35), syp(c, iD + 0.12, 0.35, iH - 0.55), 0.22 * c.S, 0, TAU);
  ctx.fillStyle = c.paper;
  ctx.fill();
  ctx.strokeStyle = c.ink;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.beginPath();
  const clock = sxp(c, iD + 0.12, 0.35);
  const clockY = syp(c, iD + 0.12, 0.35, iH - 0.55);
  ctx.moveTo(clock, clockY);
  ctx.lineTo(clock + 0.1 * c.S, clockY - 0.1 * c.S);
  ctx.moveTo(clock, clockY);
  ctx.lineTo(clock, clockY - 0.14 * c.S);
  ctx.stroke();
  // caisses et vendeurs
  for (const side of [-1, 1]) {
    const yc = side * Math.min(W * 0.42, 4.4);
    isoBox(ctx, c, iD + 1.0, iD + 1.9, yc - 1.3, yc + 0.3, 0, 1.0, c.paper, inkA(c, 0.1), inkA(c, 0.34), inkA(c, 0.85), 1.2);
    polyFill(ctx, c, [[iD + 1.0, yc - 0.45, 1.0], [iD + 1.0, yc + 0.15, 1.0], [iD + 1.0, yc + 0.15, 1.35], [iD + 1.0, yc - 0.45, 1.35]], inkA(c, 0.9));
    drawStaticFigure(ctx, c, iD + 0.7, yc - 0.55, 0.82);
    if (iH > 3.4) drawStaticFigure(ctx, c, iD + 0.7, yc - 0.2, 0.68);
  }
  // îlots de vente
  const islands = Math.min(4, 1 + Math.floor(g.stageIdx / 3));
  for (let i = 0; i < islands; i++) {
    const ix0 = iD + 2.8 + i * 1.5;
    const yc = -W * 0.4 + (i % 2) * 2.6 + (i > 1 ? 3.4 : 0);
    if (ix0 > -2) break;
    isoBox(ctx, c, ix0, ix0 + 1.1, yc - 0.9, yc + 0.9, 0, 1.15, c.paper, inkA(c, 0.12), inkA(c, 0.3), inkA(c, 0.8), 1.1);
    for (let s = 0; s < 3; s++) {
      polyFill(ctx, c, [[ix0 + 0.1, yc - 0.7 + s * 0.5, 1.16], [ix0 + 0.9, yc - 0.7 + s * 0.5, 1.16], [ix0 + 0.9, yc - 0.45 + s * 0.5, 1.16], [ix0 + 0.1, yc - 0.45 + s * 0.5, 1.16]], inkA(c, 0.5));
    }
  }
  // portants à vêtements
  if (style >= 1) {
    for (let i = 0; i < 2; i++) {
      const ix = iD + 3.4 + i * 2.1;
      const yc = W * 0.38 - 1.4;
      if (ix > -2) break;
      ctx.strokeStyle = inkA(c, 0.8);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(sxp(c, ix, yc - 1.2), syp(c, ix, yc - 1.2, 0));
      ctx.lineTo(sxp(c, ix, yc - 1.2), syp(c, ix, yc - 1.2, 1.4));
      ctx.lineTo(sxp(c, ix, yc + 1.2), syp(c, ix, yc + 1.2, 1.4));
      ctx.lineTo(sxp(c, ix, yc + 1.2), syp(c, ix, yc + 1.2, 0));
      ctx.stroke();
      for (let k = 0; k < 6; k++) {
        const yy = yc - 1.0 + k * 0.4;
        polyFill(ctx, c, [[ix, yy, 0.6], [ix, yy + 0.16, 0.6], [ix, yy + 0.16, 1.25], [ix, yy, 1.25]], inkA(c, 0.4 + (k % 2) * 0.2));
      }
    }
  }
  // escalier mécanique
  if (style >= 1 && iH > 4.2) {
    const ex0 = iD + 2.4;
    const ey = -W * 0.62;
    for (let step = 0; step < 8; step++) {
      const k = step / 8;
      isoBox(ctx, c, ex0 + k * 2.4, ex0 + 0.4 + k * 2.4, ey - 0.65, ey + 0.65, k * (iH - 1.2), k * (iH - 1.2) + 0.16, c.paper, inkA(c, 0.2), inkA(c, 0.4), inkA(c, 0.65), 0.8);
    }
    ctx.strokeStyle = inkA(c, 0.7);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(sxp(c, ex0, ey - 0.72), syp(c, ex0, ey - 0.72, 1.0));
    ctx.lineTo(sxp(c, ex0 + 2.6, ey - 0.72), syp(c, ex0 + 2.6, ey - 0.72, iH - 0.3));
    ctx.stroke();
  }
  // mezzanine
  if (style >= 1 && H > 13) {
    polyFill(ctx, c, [[iD, iy0, iH - 1.3], [iD + 2.3, iy0, iH - 1.3], [iD + 2.3, iy1, iH - 1.3], [iD, iy1, iH - 1.3]], inkA(c, 0.1), inkA(c, 0.7), 1.2);
    polyFill(ctx, c, [[iD + 2.3, iy0, iH - 1.3], [iD + 2.3, iy1, iH - 1.3], [iD + 2.3, iy1, iH], [iD + 2.3, iy0, iH]], inkA(c, 0.2), inkA(c, 0.7), 1.1);
    ctx.strokeStyle = inkA(c, 0.7);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let y = iy0 + 0.7; y < iy1; y += 1.4) {
      ctx.moveTo(sxp(c, iD + 2.3, y), syp(c, iD + 2.3, y, iH - 1.3));
      ctx.lineTo(sxp(c, iD + 2.3, y), syp(c, iD + 2.3, y, iH - 0.35));
    }
    ctx.stroke();
    for (let i = 0; i < 3; i++) drawStaticFigure(ctx, c, iD + 1.2 + px(i) * 0.9, iy0 + 1.4 + i * 2.4, 0.62);
  }
  // suspension et plantes
  if (iH > 3.6) {
    for (let i = 0; i < 3; i++) {
      const lx = iD + 2.4 + i * ((Math.abs(iD) - 3) / 3);
      const ly = -W * 0.5 + i * (W * 0.5);
      ctx.strokeStyle = inkA(c, 0.7);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sxp(c, lx, ly), syp(c, lx, ly, iH));
      ctx.lineTo(sxp(c, lx, ly), syp(c, lx, ly, iH - 0.65));
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(sxp(c, lx, ly), syp(c, lx, ly, iH - 0.75), 0.34 * c.S, 0.15 * c.S, 0, 0, TAU);
      ctx.fillStyle = inkA(c, 0.9);
      ctx.fill();
    }
  }
  for (let i = 0; i < 4; i++) {
    const x = iD + 1.4 + (i % 2) * 1.6;
    const y = iy0 + 1.2 + Math.floor(i / 2) * (iy1 - iy0 - 2.2);
    ctx.strokeStyle = inkA(c, 0.75);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(sxp(c, x, y), syp(c, x, y, 0));
    ctx.lineTo(sxp(c, x, y), syp(c, x, y, 0.45));
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(sxp(c, x, y), syp(c, x, y, 0.62), 0.24 * c.S, 0.28 * c.S, 0, 0, TAU);
    ctx.fillStyle = inkA(c, 0.12);
    ctx.fill();
    ctx.stroke();
  }
  // clients à l'intérieur
  const shoppers = Math.min(26, 5 + g.stageIdx * 2);
  for (let i = 0; i < shoppers; i++) {
    const x = iD + 1.6 + px(i * 3.7) * (Math.abs(iD) - 2.4);
    const y = iy0 + 0.9 + px(i * 8.9 + 3) * (iy1 - iy0 - 1.8);
    drawStaticFigure(ctx, c, x, y, 0.62 + px(i) * 0.22);
  }
  // chemin de sortie balisé
  for (let i = 0; i < 4; i++) {
    const x = -2.6 - i * 1.4;
    polyFill(ctx, c, [[x, W - 1.9, 0.02], [x + 0.5, W - 1.55, 0.02], [x, W - 1.2, 0.02]], inkA(c, 0.25));
  }
  ctx.save();
  ctx.transform((IX * c.S) / 100, (-IY * c.S) / 100, 0, c.S / 100, sxp(c, iD + 0.05, W - 1.55), syp(c, iD + 0.05, W - 1.55, 2.7));
  ctx.font = `bold ${Math.max(9, Math.round(0.24 * c.S))}px ${SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = c.ink;
  ctx.fillText('SORTIE →', 0, 0);
  ctx.restore();
  // plafond de l'intérieur
  polyFill(ctx, c, [[iD, iy0, iH], [-0.12, iy0, iH], [-0.12, iy1, iH], [iD, iy1, iH]], inkA(c, 0.14), inkA(c, 0.75), 1.2);

  // ================= DEVANTURE VITRÉE (mur gauche) =================
  const exitX0 = -3.45;
  const exitX1 = -1.75;
  for (let x = -D + 0.75; x + 1.3 < exitX0 - 0.35; x += 1.9) {
    const y = W - 1.45;
    isoBox(ctx, c, x, x + 1.3, y - 0.65, y, 0, 0.57, c.paper, inkA(c, 0.2), inkA(c, 0.28), st, 1);
    for (let item = 0; item < 3; item++) {
      const x0 = x + 0.14 + item * 0.36;
      const h = 0.86 + px(x + item) * 0.4;
      isoBox(ctx, c, x0, x0 + 0.23, y - 0.47, y - 0.14, 0.57, h, c.paper, inkA(c, 0.3), inkA(c, 0.4), inkA(c, 0.55), 0.8);
    }
    ctx.beginPath();
    line3(ctx, c, x, y + 0.05, 1.54, x + 1.3, y + 0.05, 1.54);
    ctx.strokeStyle = inkA(c, 0.42);
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }
  const glassX0 = iD + 0.2;
  const glassX1 = -0.45;
  const panels = Math.max(2, Math.round((glassX1 - glassX0) / 2.5));
  const pw = (glassX1 - glassX0) / panels;
  // socle et linteau
  polyFill(ctx, c, [[glassX0 - 0.2, W, 0], [glassX1 + 0.2, W, 0], [glassX1 + 0.2, W, 0.4], [glassX0 - 0.2, W, 0.4]], inkA(c, 0.55), st, 1.2);
  polyFill(ctx, c, [[glassX0 - 0.2, W, iH - 0.25], [glassX1 + 0.2, W, iH - 0.25], [glassX1 + 0.2, W, iH], [glassX0 - 0.2, W, iH]], inkA(c, 0.55), st, 1.2);
  for (let i = 0; i < panels; i++) {
    const x0 = glassX0 + i * pw + 0.08;
    const x1 = glassX0 + (i + 1) * pw - 0.08;
    if (x1 > exitX0 && x0 < exitX1) continue;
    polyFill(ctx, c, [[x0, W, 0.42], [x1, W, 0.42], [x1, W, iH - 0.27], [x0, W, iH - 0.27]], inkA(c, 0.02), st, 1.1);
    // reflets
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(sxp(c, x0, W), syp(c, x0, W, 0.42));
    ctx.lineTo(sxp(c, x1, W), syp(c, x1, W, 0.42));
    ctx.lineTo(sxp(c, x1, W), syp(c, x1, W, iH - 0.27));
    ctx.lineTo(sxp(c, x0, W), syp(c, x0, W, iH - 0.27));
    ctx.closePath();
    ctx.clip();
    ctx.strokeStyle = inkA(c, 0.16);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let k = -3; k < 7; k++) {
      const sx0 = sxp(c, x0, W) + k * 0.55 * c.S;
      const sy0 = syp(c, x0, W, iH);
      ctx.moveTo(sx0, sy0);
      ctx.lineTo(sx0 + 0.9 * c.S, sy0 + 1.6 * c.S);
    }
    ctx.stroke();
    ctx.restore();
  }
  // meneaux verticaux
  ctx.strokeStyle = st;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i <= panels; i++) {
    const x = glassX0 + i * pw;
    if (x > exitX0 && x < exitX1) continue;
    ctx.moveTo(sxp(c, x, W), syp(c, x, W, 0));
    ctx.lineTo(sxp(c, x, W), syp(c, x, W, iH));
  }
  ctx.stroke();
  // ================= SORTIE =================
  const exitC = (exitX0 + exitX1) / 2;
  polyFill(ctx, c, [[exitX0 - 0.18, W - 0.01, 0], [exitX0 - 0.18, W - 0.01, 2.6], [exitX1 + 0.18, W - 0.01, 2.6], [exitX1 + 0.18, W - 0.01, 0]], c.paper, st, 1.4);
  polyFill(ctx, c, [[exitX0, W - 0.02, 0.02], [exitX1, W - 0.02, 0.02], [exitX1, W - 0.02, 2.42], [exitX0, W - 0.02, 2.42]], inkA(c, 0.08), st, 1.2);
  polyFill(ctx, c, [[exitX0 + 0.08, W - 0.03, 0.1], [exitC - 0.03, W - 0.03, 0.1], [exitC - 0.03, W - 0.03, 2.3], [exitX0 + 0.08, W - 0.03, 2.3]], c.paper, inkA(c, 0.55), 1);
  polyFill(ctx, c, [[exitC + 0.03, W - 0.03, 0.1], [exitX1 - 0.08, W - 0.03, 0.1], [exitX1 - 0.08, W - 0.03, 2.3], [exitC + 0.03, W - 0.03, 2.3]], c.paper, inkA(c, 0.55), 1);
  ctx.strokeStyle = c.ink;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(sxp(c, exitC, W - 0.04), syp(c, exitC, W - 0.04, 0.1));
  ctx.lineTo(sxp(c, exitC, W - 0.04), syp(c, exitC, W - 0.04, 2.3));
  ctx.moveTo(sxp(c, exitC - 0.2, W - 0.05), syp(c, exitC - 0.2, W - 0.05, 1.15));
  ctx.lineTo(sxp(c, exitC - 0.2, W - 0.05), syp(c, exitC - 0.2, W - 0.05, 1.5));
  ctx.moveTo(sxp(c, exitC + 0.2, W - 0.05), syp(c, exitC + 0.2, W - 0.05, 1.15));
  ctx.lineTo(sxp(c, exitC + 0.2, W - 0.05), syp(c, exitC + 0.2, W - 0.05, 1.5));
  ctx.stroke();
  // auvent de sortie
  polyFill(ctx, c, [[exitX0 - 0.2, W + 1.5, 2.85], [exitX1 + 0.2, W + 1.5, 2.85], [exitX1 + 0.2, W, 2.62], [exitX0 - 0.2, W, 2.62]], c.paper, st, 1.4);
  const strips = 6;
  for (let i = 0; i < strips; i++) {
    const xa = exitX0 - 0.2 + ((exitX1 - exitX0 + 0.4) * i) / strips;
    const xb = exitX0 - 0.2 + ((exitX1 - exitX0 + 0.4) * (i + 1)) / strips;
    if (i % 2) polyFill(ctx, c, [[xa, W + 1.5, 2.85], [xb, W + 1.5, 2.85], [xb, W, 2.62], [xa, W, 2.62]], inkA(c, 0.75));
  }
  // tapis, marche et sonnette
  polyFill(ctx, c, [[exitX0 - 0.3, W + 0.15, 0.02], [exitX1 + 0.3, W + 0.15, 0.02], [exitX1 + 0.3, W + 1.7, 0.02], [exitX0 - 0.3, W + 1.7, 0.02]], inkA(c, 0.14), inkA(c, 0.45), 1);
  const lsx = sxp(c, exitC, W + 0.05);
  const lsy = syp(c, exitC, W + 0.05, 2.98);
  ctx.fillStyle = c.ink;
  ctx.beginPath();
  ctx.arc(lsx, lsy, 0.1 * c.S, 0, TAU);
  ctx.fill();
  ctx.save();
  ctx.font = `bold ${Math.max(10, Math.round(0.26 * c.S))}px ${SERIF}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const sw = ctx.measureText('SORTIE').width;
  ctx.fillStyle = c.ink;
  ctx.fillRect(lsx - sw / 2 - 6, lsy - 11, sw + 12, 22);
  ctx.fillStyle = c.paper;
  ctx.fillText('SORTIE', lsx, lsy + 1);
  ctx.restore();
  // agent de sortie et barrière de sortie
  drawStaticFigure(ctx, c, exitX1 + 1.0, W + 0.7, 0.78);
  ctx.fillStyle = inkA(c, 0.6);
  for (let i = 0; i < 2; i++) {
    const bx = sxp(c, exitC - 1.1 + i * 2.2, W + 0.9);
    const by = syp(c, exitC - 1.1 + i * 2.2, W + 0.9, 0);
    ctx.beginPath();
    ctx.ellipse(bx, by, 0.18 * c.S, 0.08 * c.S, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = inkA(c, 0.45);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(bx, by - 0.75 * c.S);
    ctx.stroke();
  }
  // enseigne extérieure SORTIE + flèche
  polyFill(ctx, c, [[exitX1 + 0.5, W + 0.9, 2.25], [exitX1 + 1.5, W + 0.9, 2.25], [exitX1 + 1.5, W + 0.9, 2.65], [exitX1 + 0.5, W + 0.9, 2.65]], inkA(c, 0.8), inkA(c, 0.9), 1);
  ctx.save();
  ctx.translate(sxp(c, exitX1 + 1.0, W + 0.92), syp(c, exitX1 + 1.0, W + 0.92, 2.45));
  ctx.rotate(Math.atan2(IY, IX));
  ctx.font = `bold ${Math.max(8, Math.round(0.22 * c.S))}px ${SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = c.paper;
  ctx.fillText('SORTIE →', 0, 0);
  ctx.restore();

  // ================= ÉTAGES SUPÉRIEURS ET ÉVOLUTION =================
  polyFill(ctx, c, [[-D, W, iH], [0, W, iH], [0, W, H], [-D, W, H]], c.paper, st, 1.5);
  const bandZ = iH + 0.55;
  if (style === 0) {
    // bardage à clins
    for (let z = iH + 0.5; z < H - 0.2; z += 0.65) {
      polyFill(ctx, c, [[-D + 0.1, W, z], [-0.1, W, z], [-0.1, W, z + 0.06], [-D + 0.1, W, z + 0.06]], inkA(c, 0.12));
    }
    // chaînage d'angle
    for (let z = iH + 0.6; z < H - 0.2; z += 0.9) {
      const toggle = Math.round((z - iH) / 0.9) % 2;
      polyFill(ctx, c, [[-D + (toggle ? 0.1 : 0.55), W, z], [-D + (toggle ? 0.75 : 1.2), W, z], [-D + (toggle ? 0.75 : 1.2), W, z + 0.42], [-D + (toggle ? 0.1 : 0.55), W, z + 0.42]], inkA(c, 0.2), inkA(c, 0.5), 0.8);
    }
  } else if (style === 1) {
    // pilastres et corniche intermédiaire
    for (let x = -D + 0.9; x < -0.6; x += 2.9) {
      polyFill(ctx, c, [[x, W, iH], [x + 0.5, W, iH], [x + 0.5, W, H], [x, W, H]], inkA(c, 0.14), inkA(c, 0.5), 0.8);
    }
    polyFill(ctx, c, [[-D, W, bandZ], [0, W, bandZ], [0, W, bandZ + 0.22], [-D, W, bandZ + 0.22]], inkA(c, 0.3), st, 1);
  } else {
    // mur-rideau vitré : trame serrée et fins montants
    polyFill(ctx, c, [[-D, W, iH], [0, W, iH], [0, W, H], [-D, W, H]], inkA(c, 0.05));
    for (let z = iH + 0.9; z < H - 0.4; z += 1.7) {
      polyFill(ctx, c, [[-D + 0.35, W, z], [-0.35, W, z], [-0.35, W, z + 1.15], [-D + 0.35, W, z + 1.15]], inkA(c, 0.2), inkA(c, 0.45), 0.8);
      polyFill(ctx, c, [[-D + 0.45, W, z + 0.08], [-0.75, W, z + 0.08], [-0.75, W, z + 0.14], [-D + 0.45, W, z + 0.14]], inkA(c, 0.4));
    }
    for (let x = -D + 0.8; x < -0.4; x += 1.35) {
      polyFill(ctx, c, [[x, W, iH], [x + 0.09, W, iH], [x + 0.09, W, H], [x, W, H]], inkA(c, 0.45));
    }
    // silhouettes d'aménagement visibles derrière les vitres de chaque étage
    let floor = 0;
    for (let z = iH + 0.9; z + 1.15 < H - 0.5; z += 1.7) {
      for (let k = 0; k < 3; k++) {
        const fx = -D + 1.2 + pseudo(floor * 4.7 + k * 2.3 + g.stageIdx) * (Math.abs(D) - 2.6);
        const type = (floor + k) % 3;
        if (type === 0) {
          polyFill(ctx, c, [[fx, W - 0.02, z + 0.12], [fx + 0.7, W - 0.02, z + 0.12], [fx + 0.7, W - 0.02, z + 0.42], [fx, W - 0.02, z + 0.42]], inkA(c, 0.28), inkA(c, 0.4), 0.7);
          polyFill(ctx, c, [[fx + 0.15, W - 0.02, z + 0.42], [fx + 0.55, W - 0.02, z + 0.42], [fx + 0.55, W - 0.02, z + 0.62], [fx + 0.15, W - 0.02, z + 0.62]], inkA(c, 0.22));
        } else if (type === 1) {
          polyFill(ctx, c, [[fx, W - 0.02, z + 0.12], [fx + 0.12, W - 0.02, z + 0.12], [fx + 0.12, W - 0.02, z + 0.9], [fx, W - 0.02, z + 0.9]], inkA(c, 0.3));
          polyFill(ctx, c, [[fx + 0.2, W - 0.02, z + 0.12], [fx + 0.32, W - 0.02, z + 0.12], [fx + 0.32, W - 0.02, z + 0.78], [fx + 0.2, W - 0.02, z + 0.78]], inkA(c, 0.24));
          polyFill(ctx, c, [[fx + 0.4, W - 0.02, z + 0.12], [fx + 0.52, W - 0.02, z + 0.12], [fx + 0.52, W - 0.02, z + 0.84], [fx + 0.4, W - 0.02, z + 0.84]], inkA(c, 0.2));
        } else {
          ctx.beginPath();
          ctx.ellipse(sxp(c, fx, W - 0.02), syp(c, fx, W - 0.02, z + 0.55), 0.22 * c.S, 0.3 * c.S, 0, 0, TAU);
          ctx.fillStyle = inkA(c, 0.2);
          ctx.fill();
          ctx.strokeStyle = inkA(c, 0.35);
          ctx.lineWidth = 0.8;
          ctx.stroke();
        }
      }
      floor++;
    }
  }
  // fenêtres classiques pour les styles 0 et 1
  if (style <= 1) {
    for (let z = iH + 1.5; z + 1.4 < H; z += 2.5) {
      for (let x = -D + 1.0; x + 1.0 < -0.8; x += 1.9) {
        polyFill(ctx, c, [[x, W, z], [x + 1.0, W, z], [x + 1.0, W, z + 1.4], [x, W, z + 1.4]], inkA(c, 0.18), inkA(c, 0.55), 1);
        polyFill(ctx, c, [[x + 0.1, W, z + 0.1], [x + 0.35, W, z + 0.1], [x + 0.35, W, z + 1.3], [x + 0.1, W, z + 1.3]], inkA(c, 0.1));
      }
    }
  }
  // balcons pour les niveaux intermédiaires
  if (style >= 1 && style <= 2 && H > 16) {
    const bz = iH + 4.4;
    polyFill(ctx, c, [[-D + 0.8, W + 0.85, bz], [-1.0, W + 0.85, bz], [-1.0, W, bz + 0.15], [-D + 0.8, W, bz + 0.15]], inkA(c, 0.16), st, 1.2);
    ctx.strokeStyle = inkA(c, 0.6);
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (let x = -D + 1.0; x < -1.0; x += 0.55) {
      ctx.moveTo(sxp(c, x, W + 0.85), syp(c, x, W + 0.85, bz));
      ctx.lineTo(sxp(c, x, W + 0.85), syp(c, x, W + 0.85, bz + 0.75));
    }
    ctx.moveTo(sxp(c, -D + 1.0, W + 0.85), syp(c, -D + 1.0, W + 0.85, bz + 0.78));
    ctx.lineTo(sxp(c, -1.0, W + 0.85), syp(c, -1.0, W + 0.85, bz + 0.78));
    ctx.stroke();
  }
  // corniche de toit
  polyFill(ctx, c, [[-D - 0.15, W + 0.45, H - 0.35], [0.2, W + 0.45, H - 0.35], [0.2, W, H], [-D - 0.15, W, H]], c.paper, st, 1.4);
  polyFill(ctx, c, [[-D - 0.25, W + 0.5, H], [0.3, W + 0.5, H], [0.3, W + 0.5, H + 0.3], [-D - 0.25, W + 0.5, H + 0.3]], inkA(c, 0.55), st, 1.2);
  // roof
  polyFill(ctx, c, [[-D, -W, H], [0, -W, H], [0, W, H], [-D, W, H]], c.paper, st, 1.5);
  drawRoofDetails(ctx, c, D, W, H, g.stageIdx >= 2 || g.portalWorks >= 2);
  // enseigne de toit à partir du niveau 3
  if (g.stageIdx >= 2) {
    const bx = -D * 0.5;
    const by0 = -Math.min(6.5, W * 0.72);
    const by1 = Math.min(6.5, W * 0.72);
    const bz0 = H + 1.2;
    const bz1 = H + 3.6;
    const board = inkA(c, 0.9);
    polyFill(ctx, c, [[bx, by0, bz0], [bx, by1, bz0], [bx, by1, bz1], [bx, by0, bz1]], board, st, 1.4);
    polyFill(ctx, c, [[bx, by0, bz0], [bx, by1, bz0], [bx, by1, bz0 - 0.18], [bx, by0, bz0 - 0.18]], inkA(c, 0.4), st, 1);
    ctx.save();
    ctx.transform((IX * c.S) / 100, (-IY * c.S) / 100, 0, c.S / 100, sxp(c, bx, 0), syp(c, bx, 0, (bz0 + bz1) / 2));
    ctx.font = `bold 84px ${SERIF}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = c.paper;
    ctx.fillText(GAME_NAME.toUpperCase(), 0, -30, (by1 - by0) * 88);
    ctx.font = `600 32px ${SANS}`;
    ctx.fillText(`${g.portals} PORTIQUE${g.portals > 1 ? 'S' : ''} · NIV. ${g.level}`, 0, 51);
    ctx.restore();
  }
  // parapet
  polyFill(ctx, c, [[-D, W, H], [0, W, H], [0, W, H + 0.35], [-D, W, H + 0.35]], inkA(c, 0.1), st, 1.2);
  polyFill(ctx, c, [[0, -W, H], [0, W, H], [0, W, H + 0.35], [0, -W, H + 0.35]], inkA(c, 0.16), st, 1.2);
  // Rooftop service room kept in the far-left corner, away from the
  // central sign and roof galleries. The previous central placement caused
  // the antenna block to visually intersect the sign on compact buildings.
  const serviceX0 = -D + 0.72;
  const serviceX1 = -D + 2.55;
  const serviceY0 = -W + 0.72;
  const serviceY1 = -W + 2.55;
  isoBox(ctx, c, serviceX0, serviceX1, serviceY0, serviceY1, H + 0.35, H + 1.9, c.paper, inkA(c, 0.08), inkA(c, 0.16), st, 1.2);
  const ax = (serviceX0 + serviceX1) * 0.5;
  const ay = (serviceY0 + serviceY1) * 0.5;
  ctx.strokeStyle = st;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(sxp(c, ax, ay), syp(c, ax, ay, H + 1.9));
  ctx.lineTo(sxp(c, ax, ay), syp(c, ax, ay, H + 5 + g.stageIdx));
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(sxp(c, ax, ay), syp(c, ax, ay, H + 5 + g.stageIdx), 0.14 * c.S, 0, TAU);
  ctx.fillStyle = c.ink;
  ctx.fill();
  if (g.stageIdx >= 3) {
    const fx = ax;
    const fz = H + 3.2;
    const fy = -0.3;
    ctx.strokeStyle = st;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(sxp(c, fx, fy), syp(c, fx, fy, H + 0.35));
    ctx.lineTo(sxp(c, fx, fy), syp(c, fx, fy, fz + 1.5));
    ctx.stroke();
    const wave = Math.sin(g.time * 2.2) * 0.08;
    polyFill(ctx, c, [[fx, fy, fz + 1.5], [fx, fy + 1.4, fz + 1.42 + wave], [fx, fy + 1.4, fz + 0.95 + wave], [fx, fy, fz + 1.05]], inkA(c, 0.82), inkA(c, 0.9), 1);
    ctx.save();
    ctx.transform(-(IX * c.S) / 100, (IY * c.S) / 100, (IX * c.S) / 100, (IY * c.S) / 100, sxp(c, fx, fy + 0.7), syp(c, fx, fy + 0.7, fz + 1.28 + wave));
    ctx.fillStyle = c.paper;
    ctx.font = `bold ${Math.round(0.4 * c.S)}px ${SERIF}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(g.level), 0, 0);
    ctx.restore();
  }
}

function drawFacade(ctx: CanvasRenderingContext2D, c: Cam, g: Game) {
  const { W, R, H } = buildingDims(g);
  const gates = g.portalLayout;
  const Hd = g.maxPortalHeight + 0.31;
  const yD0 = g.doorwayY0;
  const yD1 = g.doorwayY1;
  const st = inkA(c, 0.85);
  // wall parts: filled without inner edges (the seams around the doorway must not run up to the roof)
  polyFill(ctx, c, [[0, yD1, 0], [0, W, 0], [0, W, H], [0, yD1, H]], c.paper);
  polyFill(ctx, c, [[0, -W, 0], [0, yD0, 0], [0, yD0, H], [0, -W, H]], c.paper);
  polyFill(ctx, c, [[0, yD0, Hd], [0, yD1, Hd], [0, yD1, H], [0, yD0, H]], c.paper);
  polyFill(ctx, c, [[0, -W, Hd], [0, W, Hd], [0, W, H], [0, -W, H]], inkA(c, 0.044));
  for (const gate of gates) {
    const ga = gate.y - gate.radius;
    const gb = gate.y + gate.radius;
    const lintel = gate.height + 0.31;
    polyFill(ctx, c, [[0, ga, lintel], [0, gb, lintel], [0, gb, Hd], [0, ga, Hd]], c.paper);
    const next = gates[gate.index + 1];
    if (next) {
      const right = next.y - next.radius;
      isoBox(ctx, c, -0.04, 0.10, gb, right, 0, Hd, c.paper, inkA(c, 0.15), c.paper, inkA(c, 0.55), 1);
      isoBox(ctx, c, 0, 0.23, gb, right, 0, 0.45, c.paper, inkA(c, 0.2), inkA(c, 0.29), inkA(c, 0.52), 0.8);
    }
    ctx.beginPath();
    line3(ctx, c, 0.04, ga, 0, 0.04, ga, lintel);
    line3(ctx, c, 0.04, ga, lintel, 0.04, gb, lintel);
    line3(ctx, c, 0.04, gb, lintel, 0.04, gb, 0);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = st;
    ctx.stroke();
  }
  ctx.strokeStyle = st;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(sxp(c, 0, -W), syp(c, 0, -W, 0));
  ctx.lineTo(sxp(c, 0, -W), syp(c, 0, -W, H));
  ctx.moveTo(sxp(c, 0, W), syp(c, 0, W, 0));
  ctx.lineTo(sxp(c, 0, W), syp(c, 0, W, H));
  ctx.stroke();
  const sb = Math.min(Math.max(R + 1.5, (yD1 - yD0) / 2 + 0.9), W - 0.4);
  const sz0 = Hd + 0.6 + 0.72 * R;
  const sz1 = sz0 + 2.05;
  for (const z of [Hd + 0.1, sz1 + 0.15, H - 0.28]) {
    polyFill(ctx, c, [[0.045, -W, z], [0.045, W, z], [0.045, W, z + 0.10], [0.045, -W, z + 0.10]], inkA(c, 0.33));
  }
  // ground-floor display windows on both sides of the doorway
  for (const [lo0, hi0] of [[yD1 + 0.6, W - 0.4], [-W + 0.4, yD0 - 0.6]] as [number, number][]) {
    const spanW = hi0 - lo0;
    if (spanW < 1) continue;
    const panes = Math.max(1, Math.floor(spanW / 2.3));
    const pw = spanW / panes;
    for (let i = 0; i < panes; i++) {
      const lo = lo0 + i * pw + 0.15;
      const hi = lo0 + (i + 1) * pw - 0.15;
      polyFill(ctx, c, [[0, lo, 0.9], [0, hi, 0.9], [0, hi, Hd - 0.25], [0, lo, Hd - 0.25]], inkA(c, 0.14), st, 1.2);
      const ym = (lo + hi) / 2;
      polyFill(ctx, c, [[0.01, lo + 0.12, 1.02], [0.01, lo + 0.37, 1.02], [0.01, hi - 0.18, Hd - 0.41], [0.01, hi - 0.42, Hd - 0.41]], inkA(c, 0.12));
      polyFill(ctx, c, [[0.025, lo + 0.13, 1.13], [0.025, hi - 0.13, 1.13], [0.025, hi - 0.13, 1.42], [0.025, lo + 0.13, 1.42]], inkA(c, 0.45));
      for (const point of [0.28, 0.52, 0.74]) {
        const y = lo + (hi - lo) * point;
        polyFill(ctx, c, [[0.025, y - 0.08, 1.43], [0.025, y + 0.08, 1.43], [0.025, y + 0.08, 1.79], [0.025, y - 0.08, 1.79]], c.paper, inkA(c, 0.48), 0.75);
      }
      ctx.beginPath();
      line3(ctx, c, 0.03, ym, 0.9, 0.03, ym, Hd - 0.25);
      line3(ctx, c, 0.03, lo, Hd - 0.6, 0.03, hi, Hd - 0.6);
      ctx.lineWidth = 0.9;
      ctx.strokeStyle = inkA(c, 0.49);
      ctx.stroke();
      isoBox(ctx, c, 0, 0.20, lo - 0.06, hi + 0.06, 0.76, 0.9, c.paper, inkA(c, 0.26), inkA(c, 0.38), inkA(c, 0.43), 0.9);
    }
  }
  // upper windows
  for (let z = sz1 + 0.55; z + 1.4 < H; z += 2.7) {
    for (let y = -W + 0.9; y + 1.0 < W - 0.6; y += 1.9) {
      polyFill(ctx, c, [[0, y, z], [0, y + 1.0, z], [0, y + 1.0, z + 1.4], [0, y, z + 1.4]], inkA(c, 0.16), st, 1);
      polyFill(ctx, c, [[0.01, y + 0.11, z + 0.12], [0.01, y + 0.39, z + 0.12], [0.01, y + 0.84, z + 1.28], [0.01, y + 0.56, z + 1.28]], inkA(c, 0.14));
    }
  }
  // sign board, above the canopies which rise in front of the facade on screen
  polyFill(ctx, c, [[0, -sb, sz0], [0, sb, sz0], [0, sb, sz1], [0, -sb, sz1]], inkA(c, 0.07), st, 1.5);
  ctx.save();
  facadeTransform(ctx, c);
  ctx.font = `bold 100px ${SERIF}`;
  const text = GAME_NAME.toUpperCase();
  const w = ctx.measureText(text).width;
  const boardW = 2 * sb * 100 * 0.9;
  const fs = Math.min(76, Math.max(20, boardW / (w / 100)));
  ctx.font = `bold ${fs}px ${SERIF}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = c.ink;
  ctx.fillText(text, 0, -(sz0 + 0.52) * 100);
  const lfs = Math.min(34, Math.max(13, fs * 0.6));
  ctx.font = `600 ${lfs}px ${SANS}`;
  const lvl = `NIV. ${g.level}  ·  ${STAGES[g.stageIdx].name.toUpperCase()}`;
  ctx.fillText(lvl, 0, -(sz0 + 1.12) * 100);
  // progression vers le niveau suivant
  const bw = sb * 160;
  ctx.fillStyle = inkA(c, 0.18);
  ctx.fillRect(-bw / 2, -(sz0 + 1.62) * 100, bw, 12);
  ctx.fillStyle = c.ink;
  ctx.fillRect(-bw / 2, -(sz0 + 1.62) * 100, bw * g.levelProgress, 12);
  ctx.font = `600 ${Math.max(11, Math.round(lfs * 0.62))}px ${SANS}`;
  ctx.fillStyle = inkA(c, 0.7);
  ctx.textAlign = 'left';
  ctx.fillText(`${Math.round(g.levelProgress * 100)} %`, bw / 2 + 10, -(sz0 + 1.5) * 100);
  ctx.restore();
  // awnings above the display windows
  for (const [lo, hi] of [[yD1 + 0.55, W - 0.35], [-W + 0.35, yD0 - 0.55]] as [number, number][]) {
    if (hi - lo < 1.2) continue;
    const steps = Math.max(3, Math.floor((hi - lo) / 0.55));
    const wide = (hi - lo) / steps;
    const zTop = Hd - 0.18;
    for (let i = 0; i < steps; i++) {
      const yA = lo + i * wide;
      const yB = yA + wide;
      polyFill(ctx, c, [[0, yA, zTop], [0, yB, zTop], [0.85, yB, zTop - 0.55], [0.85, yA, zTop - 0.55]], i % 2 === 0 ? c.ink : inkA(c, 0.22), inkA(c, 0.8), 0.8);
    }
    polyFill(ctx, c, [[0.85, lo, zTop - 0.55], [0.85, hi, zTop - 0.55], [0.85, hi, zTop - 0.42], [0.85, lo, zTop - 0.42]], inkA(c, 0.35), inkA(c, 0.75), 1);
  }
  // hanging round shop sign
  const hy = yD1 + 0.85;
  const hz = Hd + 3.15;
  ctx.strokeStyle = c.ink;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(sxp(c, 0, hy), syp(c, 0, hy, hz));
  ctx.lineTo(sxp(c, 0.95, hy), syp(c, 0.95, hy, hz));
  ctx.moveTo(sxp(c, 1.05, hy), syp(c, 1.05, hy, hz));
  ctx.lineTo(sxp(c, 1.05, hy), syp(c, 1.05, hy, hz - 0.45));
  ctx.stroke();
  const hx = sxp(c, 1.05, hy);
  const hyy = syp(c, 1.05, hy, hz - 0.85);
  ctx.beginPath();
  ctx.arc(hx, hyy, 0.46 * c.S, 0, TAU);
  ctx.fillStyle = c.paper;
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = c.ink;
  ctx.font = `bold ${Math.round(0.34 * c.S)}px ${SERIF}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(GAME_MONOGRAM, hx, hyy);
  // doorway frame
  ctx.strokeStyle = c.ink;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(sxp(c, 0, yD0), syp(c, 0, yD0, 0));
  ctx.lineTo(sxp(c, 0, yD0), syp(c, 0, yD0, Hd));
  ctx.lineTo(sxp(c, 0, yD1), syp(c, 0, yD1, Hd));
  ctx.lineTo(sxp(c, 0, yD1), syp(c, 0, yD1, 0));
  ctx.stroke();
  for (const gate of gates) drawPortalPlaque(ctx, c, gate);
  // open banner (promotion)
  if (g.u.promotion > 0) {
    const by = yD1 + 0.9;
    const bz = Hd + 0.35;
    polyFill(ctx, c, [[0, by, bz], [0, by + 1.1, bz], [0, by + 1.1, bz + 3.1], [0, by, bz + 3.1]], c.ink);
    ctx.save();
    facadeTransform(ctx, c);
    ctx.translate(-(by + 0.55) * 100, -(bz + 1.6) * 100);
    ctx.rotate(-Math.PI / 2);
    ctx.font = `bold 44px ${SERIF}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = c.paper;
    ctx.fillText('OUVERT', 0, 0);
    ctx.restore();
  }
}

function drawFlywheel(ctx: CanvasRenderingContext2D, c: Cam, g: Game) {
  if (g.u.gears === 0) return;
  const yF = g.doorwayY1 + 0.75;
  const zc = Math.min(g.doorH + 0.1, 2.4);
  ctx.save();
  facadeTransform(ctx, c);
  ctx.translate(-yF * 100, -zc * 100);
  const rot = g.doorTheta * 2;
  const gear = (r: number, teeth: number, a: number) => {
    ctx.beginPath();
    for (let i = 0; i < teeth * 2; i++) {
      const rr = i % 2 === 0 ? r : r * 0.82;
      const ang = a + (i * Math.PI) / teeth;
      const px = Math.cos(ang) * rr;
      const py = Math.sin(ang) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = c.paper;
    ctx.fill();
    ctx.strokeStyle = c.ink;
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.3, 0, TAU);
    ctx.fillStyle = c.ink;
    ctx.fill();
    for (let i = 0; i < 4; i++) {
      const ang = a + (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(ang) * r * 0.78, Math.sin(ang) * r * 0.78);
      ctx.strokeStyle = c.ink;
      ctx.lineWidth = 4;
      ctx.stroke();
    }
  };
  gear(68, 10, rot);
  if (g.u.gears >= 3) {
    ctx.translate(-108, -6);
    gear(40, 7, -rot * 1.4);
  }
  ctx.restore();
}


function drawArcSegment(ctx: CanvasRenderingContext2D, c: Cam, R: number, H: number, yP: number, a0: number, a1: number) {
  const x0 = Math.cos(a0) * R;
  const y0 = yP + Math.sin(a0) * R;
  const x1 = Math.cos(a1) * R;
  const y1 = yP + Math.sin(a1) * R;
  polyFill(ctx, c, [[x0, y0, 0.12], [x1, y1, 0.12], [x1, y1, H - 0.26], [x0, y0, H - 0.26]], inkA(c, 0.09), inkA(c, 0.8), 1.1);
  polyFill(ctx, c, [[x0, y0, H - 0.26], [x1, y1, H - 0.26], [x1, y1, H], [x0, y0, H]], inkA(c, 0.6));
  polyFill(ctx, c, [[x0, y0, 0], [x1, y1, 0], [x1, y1, 0.14], [x0, y0, 0.14]], inkA(c, 0.5));
}

function drawBlade(ctx: CanvasRenderingContext2D, c: Cam, g: Game, gate: PortalLayout, b: number) {
  const { radius: R, height: H, y: yP } = gate;
  const R1 = R - 0.12;
  const z0 = 0.05;
  const z1 = H - 0.32;
  const shape = BLADE_SHAPES[g.state.blade] ?? BLADE_SHAPES.straight;
  const st = inkA(c, 0.92);
  shape.forEach((line, li) => {
    const pts = line.map(([r, d]) => [Math.cos(b + d) * r * R1, yP + Math.sin(b + d) * r * R1] as const);
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i];
      const q = pts[i + 1];
      polyFill(ctx, c, [[p[0], p[1], z0], [q[0], q[1], z0], [q[0], q[1], z1], [p[0], p[1], z1]], li === 0 ? inkA(c, 0.1) : inkA(c, 0.35), st, li === 0 ? 1.4 : 1);
    }
    ctx.strokeStyle = st;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(sxp(c, pts[0][0], pts[0][1]), syp(c, pts[0][0], pts[0][1], z1));
    for (let i = 1; i < pts.length; i++) ctx.lineTo(sxp(c, pts[i][0], pts[i][1]), syp(c, pts[i][0], pts[i][1], z1));
    ctx.stroke();
    if (li === 0) {
      ctx.lineWidth = 2;
      ctx.strokeStyle = inkA(c, 0.75);
      ctx.beginPath();
      ctx.moveTo(sxp(c, pts[0][0], pts[0][1]), syp(c, pts[0][0], pts[0][1], 1.0));
      ctx.lineTo(sxp(c, pts[pts.length - 1][0], pts[pts.length - 1][1]), syp(c, pts[pts.length - 1][0], pts[pts.length - 1][1], 1.0));
      ctx.stroke();
    }
  });
}

function drawShaft(ctx: CanvasRenderingContext2D, c: Cam, gate: PortalLayout) {
  const yP = gate.y;
  const r = (0.14 + gate.level * 0.03) * Math.SQRT2 * IX * c.S;
  const sx = sxp(c, 0, yP);
  const top = syp(c, 0, yP, gate.height - 0.32);
  const bot = syp(c, 0, yP, 0);
  ctx.fillStyle = inkA(c, 0.85);
  ctx.fillRect(sx - r, top, 2 * r, bot - top);
  ctx.strokeStyle = c.ink;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(sx + r * 0.3, top);
  ctx.lineTo(sx + r * 0.3, bot);
  ctx.stroke();
  groundEllipse(ctx, c, 0, yP, 0, 0.2);
  ctx.fillStyle = inkA(c, 0.5);
  ctx.fill();
}

function drawCanopy(ctx: CanvasRenderingContext2D, c: Cam, g: Game, gate: PortalLayout) {
  const { radius: R, height: H, y: yP } = gate;
  const T = 0.28 + gate.level * 0.04;
  const Y = Math.max(6, R + 3.5);
  ctx.save();
  // only the shopfront half of the round canopy is visible (world x >= 0)
  const ax = sxp(c, 0, yP - Y);
  const ay = syp(c, 0, yP - Y, H + T);
  const bx = sxp(c, 0, yP + Y);
  const by = syp(c, 0, yP + Y, H + T);
  const dx = 0.5 * c.S * Y * 8;
  const dy = 0.288 * c.S * Y * 8;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.lineTo(bx, by);
  ctx.lineTo(bx + dx, by + dy);
  ctx.lineTo(ax + dx, ay + dy);
  ctx.closePath();
  ctx.clip();
  groundEllipse(ctx, c, 0, yP, H, R);
  ctx.fillStyle = c.ink;
  ctx.fill();
  groundEllipse(ctx, c, 0, yP, H + T * 0.36, R * 0.99);
  ctx.lineWidth = Math.max(0.8, c.S * 0.04);
  ctx.strokeStyle = c.paper;
  ctx.stroke();
  groundEllipse(ctx, c, 0, yP, H + T, R);
  ctx.fillStyle = c.paper;
  ctx.fill();
  ctx.strokeStyle = c.ink;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // alternate light panels on the canopy
  for (let i = 0; i < 12; i += 2) {
    const a0 = (i * Math.PI) / 6;
    const a1 = ((i + 1) * Math.PI) / 6;
    ctx.beginPath();
    const hubX = sxp(c, 0, yP);
    const hubY = syp(c, 0, yP, H + T);
    ctx.moveTo(hubX, hubY);
    const steps = 5;
    for (let k = 0; k <= steps; k++) {
      const a = a0 + ((a1 - a0) * k) / steps;
      ctx.lineTo(sxp(c, Math.cos(a) * R, yP + Math.sin(a) * R), syp(c, Math.cos(a) * R, yP + Math.sin(a) * R, H + T));
    }
    for (let k = steps; k >= 0; k--) {
      const a = a0 + ((a1 - a0) * k) / steps;
      ctx.lineTo(sxp(c, Math.cos(a) * R * 0.35, yP + Math.sin(a) * R * 0.35), syp(c, Math.cos(a) * R * 0.35, yP + Math.sin(a) * R * 0.35, H + T));
    }
    ctx.closePath();
    ctx.fillStyle = inkA(c, 0.06);
    ctx.fill();
  }
  // pendent lights at the rim
  for (let i = 0; i < 3; i++) {
    const a = 0.55 + i * (Math.PI - 1.1) / 2;
    const lx = Math.cos(a) * R * 0.94;
    const ly = yP + Math.sin(a) * R * 0.94;
    const sway = Math.sin(g.time * 1.6 + i * 1.3) * 0.03 * c.S;
    const px = sxp(c, lx, ly) + sway;
    const py = syp(c, lx, ly, H + T) + 0.08 * c.S;
    ctx.strokeStyle = inkA(c, 0.8);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px, py + 0.28 * c.S);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(px, py + 0.34 * c.S, 0.09 * c.S, 0, TAU);
    ctx.fillStyle = c.ink;
    ctx.fill();
  }
  groundEllipse(ctx, c, 0, yP, H + T, R * 0.8);
  ctx.strokeStyle = inkA(c, 0.35);
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.beginPath();
  const hub = syp(c, 0, yP, H + T);
  for (let a = 0; a < TAU; a += Math.PI / 6) {
    ctx.moveTo(sxp(c, 0, yP), hub);
    ctx.lineTo(sxp(c, Math.cos(a) * R * 0.8, yP + Math.sin(a) * R * 0.8), syp(c, Math.cos(a) * R * 0.8, yP + Math.sin(a) * R * 0.8, H + T));
  }
  ctx.stroke();
  // Ventilation grilles and a raised service spine make the canopy read as a real turnstile roof.
  for (let side = -1; side <= 1; side += 2) {
    const vx = side * R * 0.58;
    const vy = yP - R * 0.48;
    const ventW = Math.max(0.34, R * 0.16);
    const ventD = Math.max(0.48, R * 0.2);
    isoBox(ctx, c, vx - ventW, vx + ventW, vy - ventD, vy + ventD, H + T + 0.015, H + T + 0.13, inkA(c, 0.12), inkA(c, 0.72), c.paper, inkA(c, 0.8), 0.8);
    for (let slat = -1; slat <= 1; slat++) {
      const yy = vy + slat * ventD * 0.48;
      ctx.strokeStyle = inkA(c, 0.62);
      ctx.lineWidth = Math.max(0.6, c.S * 0.018);
      ctx.beginPath();
      ctx.moveTo(sxp(c, vx - ventW * 0.72, yy), syp(c, vx - ventW * 0.72, yy, H + T + 0.14));
      ctx.lineTo(sxp(c, vx + ventW * 0.72, yy), syp(c, vx + ventW * 0.72, yy, H + T + 0.14));
      ctx.stroke();
    }
  }
  // slim luminous-looking guide strips around the roof edge
  ctx.strokeStyle = inkA(c, 0.42);
  ctx.lineWidth = Math.max(1, c.S * 0.035);
  for (const a of [0.18, 0.42, 0.66, 0.9, 1.14, 1.38, 1.62, 1.86, 2.1, 2.34, 2.58, 2.82]) {
    const x = Math.cos(a) * R * 0.96;
    const y = yP + Math.sin(a) * R * 0.96;
    ctx.beginPath();
    ctx.arc(sxp(c, x, y), syp(c, x, y, H + T + 0.025), Math.max(1, c.S * 0.035), 0, TAU);
    ctx.stroke();
  }
  // number plate on the front rim
  const px = sxp(c, R * 0.74, yP + R * 0.5);
  const py = syp(c, R * 0.74, yP + R * 0.5, H + T + 0.06);
  const pr = Math.max(7, 0.2 * c.S);
  ctx.beginPath();
  ctx.arc(px, py, pr, 0, TAU);
  ctx.fillStyle = c.paper;
  ctx.fill();
  ctx.strokeStyle = c.ink;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = c.ink;
  ctx.font = `bold ${Math.round(pr * 1.5)}px ${SERIF}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(portalNumber(gate.index), px, py + 0.5);
  ctx.restore();
}

function drawPortalThreshold(ctx: CanvasRenderingContext2D, c: Cam, gate: PortalLayout) {
  const points = [];
  for (let i = 0; i <= 20; i++) {
    const a = -Math.PI / 2 + Math.PI * i / 20;
    points.push([Math.cos(a) * gate.radius, gate.y + Math.sin(a) * gate.radius, 0.015]);
  }
  polyFill(ctx, c, points, c.paper, inkA(c, 0.59), 1.15);
  polyFill(ctx, c, points, inkA(c, 0.1));
}

function drawDoorLayer(ctx: CanvasRenderingContext2D, c: Cam, g: Game, layer: 'back' | 'front') {
  const th = g.doorTheta;
  const N = g.N;
  const span = TAU / N;
  const back = layer === 'back';
  const deg = Math.PI / 180;
  const items: { key: number; draw: () => void }[] = [];
  for (const gate of g.portalLayout) {
    const { radius: R, height: H, y: yP } = gate;
    if (back) {
      groundEllipse(ctx, c, 0, yP, 0.01, R);
      ctx.fillStyle = inkA(c, 0.07);
      ctx.fill();
      ctx.strokeStyle = inkA(c, 0.6);
      ctx.lineWidth = 1.5;
      ctx.stroke();
      items.push({ key: -100, draw: () => drawShaft(ctx, c, gate) });
    } else {
      drawPortalThreshold(ctx, c, gate);
    }
    const opening = (30 + gate.level * 1.8) * deg;
    const ranges: [number, number][] = [
      [opening, Math.PI - opening],
      [Math.PI + opening, TAU - opening],
    ];
    const step = 7.5 * deg;
    for (const [a0, a1] of ranges) {
      for (let a = a0; a < a1 - 1e-6; a += step) {
        const mid = a + step / 2;
        if (Math.cos(mid) < 0 !== back) continue;
        const key = (Math.cos(mid) + Math.sin(mid)) * R + yP;
        items.push({ key, draw: () => drawArcSegment(ctx, c, R, H, yP, a, Math.min(a + step, a1)) });
      }
    }
    const fast = Math.abs(g.omega) > 2.4 && !g.reducedMotion;
    for (let k = 0; k < N; k++) {
      const b = th + k * span;
      if (Math.cos(b) < 0 !== back) continue;
      const key = (Math.cos(b) + Math.sin(b)) * R + yP;
      items.push({ key, draw: () => drawBlade(ctx, c, g, gate, b) });
      if (fast) {
        const ghostA = Math.min(0.22, Math.abs(g.omega) * 0.022);
        for (const lag of [0.1, 0.22]) {
          const bg = b - g.omega * lag * 0.12;
          if (Math.cos(bg) < 0 !== back) continue;
          items.push({
            key: (Math.cos(bg) + Math.sin(bg)) * R + yP,
            draw: () => {
              ctx.strokeStyle = inkA(c, ghostA);
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.moveTo(sxp(c, Math.cos(bg) * 0.2, yP + Math.sin(bg) * 0.2), syp(c, Math.cos(bg) * 0.2, yP + Math.sin(bg) * 0.2, H - 0.32));
              for (const rr of [0.4, 0.65, 0.9]) ctx.lineTo(sxp(c, Math.cos(bg) * R * rr, yP + Math.sin(bg) * R * rr), syp(c, Math.cos(bg) * R * rr, yP + Math.sin(bg) * R * rr, H - 0.32 - rr * 0.15));
              ctx.stroke();
            },
          });
        }
      }
    }
  }
  if (!back) {
    for (let comp = 0; comp < g.comps.length; comp++) {
      for (const p of g.comps[comp]) {
        if (p.x < 0) continue;
        items.push({
          key: p.x + p.y,
          draw: () => {
            const a = th + (comp % N) * span + p.rel;
            const dir = Math.sign(-g.omega * (Math.sin(a) + Math.cos(a))) || 1;
            drawFigure(ctx, c, p, sxp(c, p.x, p.y), syp(c, p.x, p.y, 0), 'ride', dir, g.time, 1);
          },
        });
      }
    }
  }
  items.sort((a, b) => a.key - b.key);
  for (const it of items) it.draw();
  if (!back) {
    const spin = Math.abs(g.omega);
    if (spin > g.flingOmega * 0.55 && !g.reducedMotion) {
      const alpha = Math.min(0.4, (spin / g.flingOmega - 0.5) * 0.35);
      for (const gate of g.portalLayout) {
        const { radius: R, height: H, y: yP } = gate;
        ctx.strokeStyle = inkA(c, alpha);
        ctx.lineWidth = 2;
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          const a0 = g.time * Math.sign(g.omega) * 2 + i * 2.1;
          const rr = R + 0.25 + i * 0.12;
          for (let k = 0; k <= 10; k++) {
            const a = a0 + k * 0.09;
            const px = sxp(c, Math.cos(a) * rr, yP + Math.sin(a) * rr);
            const py = syp(c, Math.cos(a) * rr, yP + Math.sin(a) * rr, H + 0.3 - k * 0.135);
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
        }
      }
    }
    for (const gate of g.portalLayout) drawCanopy(ctx, c, g, gate);
  }
}

type Item = { d: number; p?: Person; draw?: () => void };

function drawEntities(ctx: CanvasRenderingContext2D, c: Cam, g: Game) {
  const { W, R } = buildingDims(g);
  const items: Item[] = plazaProps(ctx, c, g).filter((item) => !item.back);
  for (const p of g.queue) if (p.state === 'queue') items.push({ d: p.x + p.y, p });
  for (const p of g.people) if (p.state === 'exiting' && !p.inside) items.push({ d: p.x + p.y, p });
  for (const v of g.vehicles) items.push({ d: v.x + v.y, draw: () => drawVehicle(ctx, c, v) });
  for (const a of g.actors) items.push({ d: a.x + a.y, draw: () => drawActor(ctx, c, a, g.time) });
  const lamp = (x: number, y: number) => items.push({ d: x + y, draw: () => drawLamp(ctx, c, x, y) });
  lamp(4, -W - 2.6);
  lamp(14, -W - 2.6);
  lamp(24, -W - 2.6);
  items.push({ d: 10 + W + 3.3, draw: () => drawBusStop(ctx, c, 10, W + 3.3) });
  if (g.events.subwayUnlocked) items.push({ d: 5.5 + W + 1.05, draw: () => drawSubway(ctx, c, 5.5, W + 1.05) });
  if (g.u.fees > 0) items.push({ d: 1.4 - R - 1.8, draw: () => drawBooth(ctx, c, g) });
  if (g.u.auto > 0) items.push({ d: 0.6 + R + 0.9, draw: () => drawMotor(ctx, c, g) });
  items.push({ d: 0.9 + g.doorwayY0 - 1.35, draw: () => drawPlanter(ctx, c, 0.9, g.doorwayY0 - 1.35, 0.95, g.time) });
  items.push({ d: 0.9 + g.doorwayY1 + 1.35, draw: () => drawPlanter(ctx, c, 0.9, g.doorwayY1 + 1.35, 1.1, g.time) });
  if (g.u.promotion >= 3) items.push({ d: 1.9 + g.doorwayY0 - 1.9, draw: () => drawBalloons(ctx, c, 1.9, g.doorwayY0 - 1.9, g.time) });
  // circulation sur la route
  const lanes = [W + 4.9, W + 6.3];
  for (let i = 0; i < 3; i++) {
    const dir = i % 2 === 0 ? 1 : -1;
    const speed = 9 + i * 3.5;
    const span = 90;
    const raw = (g.time * speed * dir + i * 33 + 20) % span;
    const x = dir > 0 ? raw - 6 : span - raw - 6;
    const y = lanes[i % 2];
    items.push({ d: x + y, draw: () => drawTrafficCar(ctx, c, x, y, dir, i) });
  }
  items.sort((a, b) => a.d - b.d);
  const batch: CrowdEntry[] = [];
  const flush = () => {
    if (batch.length === 0) return;
    drawCrowd(ctx, c, batch, g.time);
    batch.length = 0;
  };
  for (const it of items) {
    if (it.p) {
      const p = it.p;
      const sx = sxp(c, p.x, p.y);
      const sy = syp(c, p.x, p.y, 0);
      if (sx < -60 || sx > c.W + 60 || sy < -80 || sy > c.H + 80) continue;
      batch.push({ p, sx, sy });
    } else {
      flush();
      it.draw?.();
    }
  }
  flush();
}

function drawLamp(ctx: CanvasRenderingContext2D, c: Cam, x: number, y: number) {
  const S = c.S;
  const sx = sxp(c, x, y);
  const sy = syp(c, x, y, 0);
  ctx.strokeStyle = c.ink;
  ctx.lineWidth = Math.max(1.5, 0.07 * S);
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(sx, sy - 3.2 * S);
  ctx.lineTo(sx + 0.5 * S, sy - 3.35 * S);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(sx + 0.55 * S, sy - 3.3 * S, 0.22 * S, 0.12 * S, 0, 0, TAU);
  ctx.fillStyle = c.ink;
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(sx, sy, 0.25 * S, 0.11 * S, 0, 0, TAU);
  ctx.fillStyle = inkA(c, 0.9);
  ctx.fill();
}

function drawBusStop(ctx: CanvasRenderingContext2D, c: Cam, x: number, y: number) {
  const S = c.S;
  const sx = sxp(c, x, y);
  const sy = syp(c, x, y, 0);
  ctx.strokeStyle = c.ink;
  ctx.lineWidth = Math.max(1.5, 0.06 * S);
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(sx, sy - 2.6 * S);
  ctx.stroke();
  ctx.fillStyle = c.ink;
  ctx.fillRect(sx - 0.55 * S, sy - 3.0 * S, 1.1 * S, 0.5 * S);
  ctx.fillStyle = c.paper;
  ctx.font = `bold ${Math.round(0.3 * S)}px ${SERIF}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('BUS', sx, sy - 2.75 * S);
  // bench
  isoBox(ctx, c, x + 0.8, x + 2.4, y - 0.3, y + 0.3, 0.35, 0.45, c.paper, inkA(c, 0.1), inkA(c, 0.2), c.ink, 1.2);
}

function drawSubway(ctx: CanvasRenderingContext2D, c: Cam, x: number, y: number) {
  const S = c.S;
  const st = c.ink;
  isoBox(ctx, c, x - 0.9, x + 0.9, y - 0.65, y + 0.65, 0, 0.85, c.paper, inkA(c, 0.1), inkA(c, 0.2), st, 1.4);
  polyFill(ctx, c, [[x - 0.65, y - 0.4, 0.851], [x + 0.65, y - 0.4, 0.851], [x + 0.65, y + 0.4, 0.851], [x - 0.65, y + 0.4, 0.851]], inkA(c, 0.8));
  // steps hint
  ctx.strokeStyle = c.paper;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = -2; i <= 2; i++) {
    ctx.moveTo(sxp(c, x + i * 0.22, y - 0.38), syp(c, x + i * 0.22, y - 0.38, 0.851));
    ctx.lineTo(sxp(c, x + i * 0.22, y + 0.38), syp(c, x + i * 0.22, y + 0.38, 0.851));
  }
  ctx.stroke();
  // sign pole with M
  const sx = sxp(c, x + 0.9, y - 0.65);
  const sy = syp(c, x + 0.9, y - 0.65, 0);
  ctx.strokeStyle = st;
  ctx.lineWidth = Math.max(1.5, 0.06 * S);
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(sx, sy - 2.2 * S);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(sx, sy - 2.45 * S, 0.42 * S, 0, TAU);
  ctx.fillStyle = c.ink;
  ctx.fill();
  ctx.fillStyle = c.paper;
  ctx.font = `bold ${Math.round(0.55 * S)}px ${SERIF}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('M', sx, sy - 2.42 * S);
}

function drawBooth(ctx: CanvasRenderingContext2D, c: Cam, g: Game) {
  const st = c.ink;
  const x0 = 0.8;
  const x1 = 2.0;
  const yc = Math.max(-g.W + 1.2, g.doorwayY0 - 2.0);
  const y0 = yc - 0.6;
  const y1 = yc + 0.6;
  isoBox(ctx, c, x0, x1, y0, y1, 0, 1.9, c.paper, inkA(c, 0.08), inkA(c, 0.16), st, 1.4);
  polyFill(ctx, c, [[x1, y0 + 0.25, 0.9], [x1, y1 - 0.25, 0.9], [x1, y1 - 0.25, 1.5], [x1, y0 + 0.25, 1.5]], inkA(c, 0.35), st, 1);
  isoBox(ctx, c, x0 - 0.15, x1 + 0.15, y0 - 0.15, y1 + 0.15, 1.9, 2.05, c.paper, inkA(c, 0.2), inkA(c, 0.35), st, 1.2);
  const sx = sxp(c, (x0 + x1) / 2, (y0 + y1) / 2);
  const sy = syp(c, (x0 + x1) / 2, (y0 + y1) / 2, 2.05);
  ctx.font = `bold ${Math.max(10, Math.round(0.26 * c.S))}px ${SERIF}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = c.ink;
  const label = `ENTRÉE ${fmtShort(g.fee)} $`;
  ctx.fillText(label, sx, sy - 0.5 * c.S);
  if (g.u.groups > 0) ctx.fillText('GROUPES 1,5×', sx, sy - 0.5 * c.S + Math.max(10, Math.round(0.26 * c.S)) + 2);
}

function fmtShort(v: number): string {
  if (v < 100) return v.toFixed(v < 10 ? 1 : 0).replace('.', ',');
  return fmt(v);
}

function drawMotor(ctx: CanvasRenderingContext2D, c: Cam, g: Game) {
  const st = c.ink;
  const x0 = 0.15;
  const x1 = 1.0;
  const yc = Math.min(g.W - 1.2, g.doorwayY1 + 1.9);
  const y0 = yc - 0.6;
  const y1 = yc + 0.6;
  isoBox(ctx, c, x0, x1, y0, y1, 0, 1.0, c.paper, inkA(c, 0.15), inkA(c, 0.3), st, 1.4);
  // pulley on the +x face
  const px = sxp(c, x1, (y0 + y1) / 2);
  const py = syp(c, x1, (y0 + y1) / 2, 0.55);
  const pr = 0.26 * c.S;
  ctx.beginPath();
  ctx.arc(px, py, pr, 0, TAU);
  ctx.fillStyle = c.paper;
  ctx.fill();
  ctx.strokeStyle = st;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  const a = g.doorTheta * 3;
  ctx.beginPath();
  ctx.moveTo(px - Math.cos(a) * pr, py - Math.sin(a) * pr);
  ctx.lineTo(px + Math.cos(a) * pr, py + Math.sin(a) * pr);
  ctx.stroke();
  // exhaust pipe
  ctx.beginPath();
  ctx.moveTo(sxp(c, x0 + 0.2, y0 + 0.25), syp(c, x0 + 0.2, y0 + 0.25, 1.0));
  ctx.lineTo(sxp(c, x0 + 0.2, y0 + 0.25), syp(c, x0 + 0.2, y0 + 0.25, 1.6));
  ctx.lineWidth = Math.max(2, 0.1 * c.S);
  ctx.stroke();
  const t = g.time;
  for (let i = 0; i < 3; i++) {
    const k = (t * 0.9 + i * 0.33) % 1;
    ctx.beginPath();
    ctx.arc(sxp(c, x0 + 0.2, y0 + 0.25) + Math.sin(t + i) * 0.1 * c.S, syp(c, x0 + 0.2, y0 + 0.25, 1.6 + k * 0.9), (0.08 + k * 0.16) * c.S, 0, TAU);
    ctx.fillStyle = inkA(c, 0.25 * (1 - k));
    ctx.fill();
  }
}

function drawTrafficCar(ctx: CanvasRenderingContext2D, c: Cam, x: number, y: number, dir: number, variant: number) {
  const S = c.S;
  const sx = sxp(c, x, y);
  const sy = syp(c, x, y, 0);
  ctx.save();
  ctx.strokeStyle = inkA(c, 0.85);
  ctx.fillStyle = inkA(c, 0.1);
  ctx.lineWidth = 1.2;
  const len = (variant === 1 ? 1.5 : 1.2) * S;
  const ht = (variant === 2 ? 0.75 : 0.6) * S;
  const w = 0.62 * S;
  ctx.beginPath();
  ctx.ellipse(sx, sy + 2, len * 0.6, w * 0.5, 0, 0, TAU);
  ctx.fillStyle = inkA(c, 0.12);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(sx - len / 2, sy);
  ctx.lineTo(sx - len / 2 + 0.12 * S, sy - ht * 0.55);
  ctx.lineTo(sx - len * 0.18, sy - ht);
  ctx.lineTo(sx + len * 0.22, sy - ht);
  ctx.lineTo(sx + len * 0.42, sy - ht * 0.55);
  ctx.lineTo(sx + len / 2, sy - ht * 0.45);
  ctx.lineTo(sx + len / 2, sy);
  ctx.closePath();
  ctx.fillStyle = c.paper;
  ctx.fill();
  ctx.stroke();
  // windows and headlight
  ctx.fillStyle = inkA(c, 0.3);
  ctx.fillRect(sx - len * 0.16 * dir, sy - ht * 0.92, len * 0.34 * dir, ht * 0.36);
  ctx.fillStyle = inkA(c, 0.25);
  ctx.fillRect(sx - len * 0.1, sy - ht * 0.7, len * 0.42, ht * 0.22);
  ctx.fillStyle = c.ink;
  ctx.beginPath();
  ctx.arc(sx + dir * (len / 2 - 0.05 * S), sy - ht * 0.52, 0.07 * S, 0, TAU);
  ctx.fill();
  // wheels
  ctx.fillStyle = inkA(c, 0.9);
  for (const wx of [-len * 0.3, len * 0.32]) {
    ctx.beginPath();
    ctx.arc(sx + wx, sy, 0.13 * S, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawPlanter(ctx: CanvasRenderingContext2D, c: Cam, x: number, y: number, s: number, t: number) {
  const S = c.S;
  const sx = sxp(c, x, y);
  const sy = syp(c, x, y, 0);
  ctx.beginPath();
  ctx.ellipse(sx, sy + 2, 0.4 * S * s, 0.16 * S * s, 0, 0, TAU);
  ctx.fillStyle = inkA(c, 0.1);
  ctx.fill();
  ctx.strokeStyle = c.ink;
  ctx.lineWidth = 1.3;
  ctx.fillStyle = inkA(c, 0.08);
  ctx.beginPath();
  ctx.moveTo(sx - 0.32 * S * s, sy - 0.55 * S * s);
  ctx.lineTo(sx + 0.32 * S * s, sy - 0.55 * S * s);
  ctx.lineTo(sx + 0.24 * S * s, sy);
  ctx.lineTo(sx - 0.24 * S * s, sy);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  const sway = Math.sin(t * 1.2 + x) * 0.03 * S;
  ctx.beginPath();
  ctx.arc(sx + sway, sy - 0.95 * S * s, 0.35 * S * s, 0, TAU);
  ctx.fillStyle = c.paper;
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(sx - 0.14 * S * s + sway, sy - 1.15 * S * s, 0.15 * S * s, 0, TAU);
  ctx.strokeStyle = inkA(c, 0.4);
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(sx + 0.1 * S * s, sy - 0.9 * S * s);
  ctx.lineTo(sx + 0.26 * S * s + sway, sy - 1.25 * S * s);
  ctx.stroke();
}

function drawBalloons(ctx: CanvasRenderingContext2D, c: Cam, x: number, y: number, t: number) {
  const S = c.S;
  const sx = sxp(c, x, y);
  const sy = syp(c, x, y, 0);
  ctx.strokeStyle = inkA(c, 0.6);
  ctx.lineWidth = 1;
  for (let i = 0; i < 4; i++) {
    const bx = sx + Math.sin(t * 0.9 + i * 1.4) * 0.16 * S + (i - 1.5) * 0.22 * S;
    const by = sy - (2.2 + (i % 2) * 0.35) * S + Math.cos(t * 1.1 + i) * 0.05 * S;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(bx + 0.1 * S, (sy + by) / 2, bx, by + 0.28 * S);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(bx, by, 0.2 * S, 0.25 * S, 0, 0, TAU);
    ctx.fillStyle = i % 2 === 0 ? c.ink : c.paper;
    ctx.fill();
    ctx.stroke();
    if (i % 2 === 1) {
      ctx.beginPath();
      ctx.arc(bx - 0.06 * S, by - 0.07 * S, 0.05 * S, 0, TAU);
      ctx.fillStyle = c.ink;
      ctx.fill();
    }
  }
}

function drawOverlays(ctx: CanvasRenderingContext2D, c: Cam, g: Game) {
  for (const p of g.people) {
    if (p.state === 'flung') drawFlung(ctx, c, p);
    else if (p.state === 'stunned') drawStunned(ctx, c, p, g.time);
  }
  for (const p of g.people) if (p.state === 'parachuting') drawParachutist(ctx, c, p, g.time);
  if (g.plane) drawPlane(ctx, c, g.plane.x, g.plane.y);
  drawEffects(ctx, c, g);
  drawGuide(ctx, c, g);
}

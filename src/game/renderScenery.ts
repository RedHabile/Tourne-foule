import { IX, IY, SERIF, TAU, groundEllipse, inkA, isoBox, line3, polyFill, sxp, syp, type Cam } from './cam';
import type { Game } from './engine';

const LIGHT = { leaf: '#a7ae8f', leafLight: '#c3c7a9', leafDark: '#7b886c', brick: '#9a5142', brickShade: '#6e3b32', stone: '#ddd4c6', water: '#a5b8b1', gold: '#c29f66' };
const DARK = { leaf: '#626d56', leafLight: '#81896e', leafDark: '#3d4a3b', brick: '#ab6556', brickShade: '#673e36', stone: '#555050', water: '#4e7775', gold: '#bc9769' };
type Colors = typeof LIGHT;

function plaza(g: Game) {
  const r = 1.25 + Math.min(0.68, g.stageIdx * 0.09);
  return { x: 4.65, y: g.W - 1.85, r, cafeX: -0.72, cafeY: -g.W - 2.35 };
}

export function drawPlazaPaving(ctx: CanvasRenderingContext2D, c: Cam, g: Game) {
  const { x, y, r, cafeX, cafeY } = plaza(g);
  for (const [px, py, w, h] of [[x, y, r + 0.78, r + 0.43], [cafeX + 1.6, cafeY + 0.06, 3.5, 1.66]]) {
    polyFill(ctx, c, [[px - w, py - h, 0.006], [px + w, py - h, 0.006], [px + w, py + h, 0.006], [px - w, py + h, 0.006]], inkA(c, 0.035), inkA(c, 0.19), 0.75);
    ctx.beginPath();
    for (let xx = px - w + 0.39; xx < px + w; xx += 0.45) {
      line3(ctx, c, xx, py - h, 0.008, xx, py + h, 0.008);
    }
    for (let yy = py - h + 0.62; yy < py + h; yy += 0.62) {
      line3(ctx, c, px - w, yy, 0.008, px + w, yy, 0.008);
    }
    ctx.lineWidth = 0.85;
    ctx.strokeStyle = inkA(c, 0.12);
    ctx.stroke();
  }
}

type Prop = { d: number; back: boolean; draw: () => void };

export function plazaProps(ctx: CanvasRenderingContext2D, c: Cam, g: Game): Prop[] {
  const colors = g.settings.theme === 'dark' ? DARK : LIGHT;
  const t = g.reducedMotion ? 0 : g.time;
  const { x, y, r, cafeX, cafeY } = plaza(g);
  const objects: Prop[] = [];
  const prop = (xx: number, yy: number, draw: () => void, forceBack = false) => {
    const sx = sxp(c, xx, yy), sy = syp(c, xx, yy, 0);
    if (sx < -c.S * 4 || sx > c.W + c.S * 4 || sy < -c.S * 3 || sy > c.H + c.S * 4) return;

    // In this isometric camera, smaller x+y is farther away.
    // Anything whose ground anchor is behind the shop's rear edge must
    // be painted before the shop, not over its walls or roof.
    const behindBuilding = forceBack || yy < -g.W;
    objects.push({ d: xx + yy, back: behindBuilding, draw });
  };

  prop(x, y, () => drawFountain(ctx, c, colors, x, y, r, t));
  // Keep the bench outside the fountain's full projected footprint. Its old
  // position overlapped the basin/water at common camera scales on tablet screens.
  const benchX = x + r * 2.15 + 1.15;
  const benchY = y + 0.18;
  prop(benchX, benchY, () => drawBench(ctx, c, colors, benchX, benchY));
  prop(cafeX, cafeY, () => drawCafe(ctx, c, colors, cafeX, cafeY, t));
  prop(cafeX + 3.12, cafeY - 0.02, () => drawTerrace(ctx, c, colors, cafeX + 3.12, cafeY - 0.02, t));
  const bedY = g.W + 3.15;
  for (const bx of g.stageIdx < 3 ? [1.25, 8.1] : [1.25, 8.1, 16.8, 23.5]) {
    prop(bx, bedY, () => drawFlowerbed(ctx, c, colors, bx, bedY, g.stageIdx >= 3 ? 0.94 : 0.72, t));
  }
  const trees = [[-4.2, -g.W - 3.15, 1.13], [8, -g.W - 2.75, 1], [17.3, -g.W - 2.7, 1.12], [26.1, -g.W - 2.55, 0.9]];
  if (g.stageIdx >= 4) trees.push([15.5, g.W + 2.95, 0.92], [23.8, g.W + 2.9, 1.08]);
  for (const [tx, ty, size] of trees) prop(tx, ty, () => drawLeafyTree(ctx, c, colors, tx, ty, size, t), ty < -g.W);
  if (g.stageIdx >= 2) {
    prop(9.2, cafeY, () => drawPennants(ctx, c, colors, 9.2, cafeY, t));
    prop(cafeX + 6.8, cafeY - 0.26, () => drawTerrace(ctx, c, colors, cafeX + 6.8, cafeY - 0.26, t + 1));
  }
  return objects;
}

/** Rear props (including the café and terrace) are painted before the shop walls. */
export function drawFarPlazaProps(ctx: CanvasRenderingContext2D, c: Cam, g: Game) {
  const far = plazaProps(ctx, c, g).filter((item) => item.back).sort((a, b) => a.d - b.d);
  for (const item of far) item.draw();
}

function drawFountain(ctx: CanvasRenderingContext2D, c: Cam, colors: Colors, x: number, y: number, r: number, t: number) {
  ctx.save();
  groundEllipse(ctx, c, x + 0.22, y + 0.24, 0.01, r * 1.12);
  ctx.fillStyle = inkA(c, 0.125);
  ctx.fill();
  for (const [z, radius, fill] of [[0.11, r * 1.075, colors.stone], [0.39, r, c.paper], [0.41, r * 0.85, colors.stone], [0.42, r * 0.77, colors.water]] as const) {
    groundEllipse(ctx, c, x, y, z, radius);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = Math.max(0.8, c.S * 0.037);
    ctx.strokeStyle = inkA(c, 0.63);
    ctx.stroke();
  }
  const f = (t * 0.83) % 1;
  for (const offset of [0.02, 0.51]) {
    const k = (f + offset) % 1;
    groundEllipse(ctx, c, x, y, 0.435, r * (0.29 + 0.42 * k));
    ctx.globalAlpha = 0.78 * (1 - k);
    ctx.strokeStyle = c.paper;
    ctx.lineWidth = 1.25;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  groundEllipse(ctx, c, x, y, 0.76, 0.26);
  ctx.fillStyle = colors.stone;
  ctx.fill();
  ctx.strokeStyle = inkA(c, 0.6);
  ctx.stroke();
  const centerX = sxp(c, x, y);
  const centerY = syp(c, x, y, 0.76);
  ctx.strokeStyle = c.paper;
  ctx.globalAlpha = 0.93;
  for (let i = 0; i < 5; i++) {
    const a = TAU * i / 5 + 0.18;
    const px = x + Math.cos(a) * r * 0.64;
    const py = y + Math.sin(a) * r * 0.64;
    const ex = sxp(c, px, py);
    const ey = syp(c, px, py, 0.46);
    const midX = (centerX + ex) * 0.5;
    const midY = centerY - c.S * (0.86 + 0.1 * Math.sin(t * 4 + i));
    ctx.beginPath();
    ctx.moveTo(centerX, centerY);
    ctx.quadraticCurveTo(midX, midY, ex, ey);
    ctx.stroke();
    const k = (t * 1.17 + i * 0.19) % 1;
    const u = 1 - k;
    ctx.beginPath();
    ctx.arc(u * u * centerX + 2 * k * u * midX + k * k * ex, u * u * centerY + 2 * k * u * midY + k * k * ey, Math.max(0.75, c.S * 0.046), 0, TAU);
    ctx.fillStyle = c.paper;
    ctx.fill();
  }
  ctx.restore();
}

function drawLeafyTree(ctx: CanvasRenderingContext2D, c: Cam, colors: Colors, x: number, y: number, scale: number, t: number) {
  ctx.save();
  groundEllipse(ctx, c, x + 0.36, y + 0.8, 0.015, scale * 0.81);
  ctx.fillStyle = inkA(c, 0.12);
  ctx.fill();
  groundEllipse(ctx, c, x, y, 0.05, scale * 0.49);
  ctx.fillStyle = colors.stone;
  ctx.fill();
  const s = c.S * scale;
  const px = sxp(c, x, y), py = syp(c, x, y, 0.065);
  const sway = Math.sin(t * 1.6 + x * 0.33) * s * 0.045;
  ctx.beginPath();
  ctx.moveTo(px, py);
  ctx.quadraticCurveTo(px + s * 0.11, py - 0.86 * s, px + sway, py - 2.52 * s);
  ctx.moveTo(px + 0.045 * s, py - 1.13 * s);
  ctx.lineTo(px - 0.45 * s + sway, py - 1.99 * s);
  ctx.lineWidth = Math.max(1.1, s * 0.097);
  ctx.strokeStyle = inkA(c, 0.88);
  ctx.stroke();
  const lobes = [[-0.52, 1.98, 0.56], [0.49, 1.99, 0.63], [-0.61, 2.41, 0.61], [0.44, 2.5, 0.65], [0.04, 2.82, 0.68], [-0.36, 2.72, 0.51], [0.12, 2.14, 0.57]];
  for (let i = 0; i < lobes.length; i++) {
    const [dx, h, r] = lobes[i];
    ctx.beginPath();
    ctx.ellipse(px + dx * s + sway, py - h * s, r * s, r * s * 0.86, -0.12, 0, TAU);
    ctx.fillStyle = i < 2 ? colors.leafDark : i < 4 || i === 6 ? colors.leaf : colors.leafLight;
    ctx.fill();
    ctx.lineWidth = Math.max(0.65, s * 0.024);
    ctx.strokeStyle = inkA(c, 0.31);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBench(ctx: CanvasRenderingContext2D, c: Cam, colors: Colors, x: number, y: number) {
  const border = inkA(c, 0.7);
  for (const bx of [x - 0.63, x + 0.53]) {
    isoBox(ctx, c, bx, bx + 0.09, y - 0.24, y + 0.14, 0, 0.47, colors.stone, colors.stone, border, border, 0.7);
  }
  for (let i = 0; i < 3; i++) {
    const yy = y - 0.26 + i * 0.17;
    isoBox(ctx, c, x - 0.8, x + 0.79, yy, yy + 0.13, 0.45, 0.51, colors.gold, colors.brick, colors.brickShade, border, 0.65);
  }
  for (const z of [0.67, 0.86]) {
    polyFill(ctx, c, [[x - 0.8, y - 0.25, z], [x + 0.79, y - 0.25, z], [x + 0.79, y - 0.25, z + 0.12], [x - 0.8, y - 0.25, z + 0.12]], colors.gold, border, 0.9);
  }
}

function drawFlowerbed(ctx: CanvasRenderingContext2D, c: Cam, colors: Colors, x: number, y: number, half: number, t: number) {
  const border = inkA(c, 0.41);
  isoBox(ctx, c, x - half, x + half, y - 0.32, y + 0.32, 0, 0.2, colors.leafDark, colors.stone, colors.stone, border, 0.85);
  for (let i = 0; i < 7; i++) {
    const xx = x + (-0.84 + i * 0.28) * half;
    const yy = y + (i % 2 ? 0.12 : -0.11);
    const h = 0.43 + (i % 3) * 0.1;
    const tx = sxp(c, xx, yy) + Math.sin(t * 2 + i) * c.S * 0.043;
    const ty = syp(c, xx, yy, h);
    ctx.strokeStyle = colors.leafDark;
    ctx.lineWidth = Math.max(0.9, c.S * 0.036);
    ctx.beginPath();
    ctx.moveTo(sxp(c, xx, yy), syp(c, xx, yy, 0.21));
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(tx, ty, Math.max(1.4, c.S * (0.065 + (i % 2) * 0.033)), 0, TAU);
    ctx.fillStyle = i % 3 ? colors.brick : colors.gold;
    ctx.fill();
  }
}

function drawCafe(ctx: CanvasRenderingContext2D, c: Cam, colors: Colors, x: number, y: number, t: number) {
  const x0 = x - 0.95, x1 = x + 0.87, y0 = y - 0.97, y1 = y + 0.97, h = 2.08;
  const edge = inkA(c, 0.69);
  isoBox(ctx, c, x0 - 0.14, x1 + 0.9, y0 - 0.14, y1 + 0.14, 0, 0.095, colors.stone, colors.stone, colors.stone, edge, 0.9);
  isoBox(ctx, c, x0, x1, y0, y1, 0.1, h, c.paper, colors.stone, c.paper, edge, 1.2);
  polyFill(ctx, c, [[x1, y0 + 0.17, 0.9], [x1, y1 - 0.17, 0.9], [x1, y1 - 0.17, 1.72], [x1, y0 + 0.17, 1.72]], inkA(c, 0.61), edge, 1);
  isoBox(ctx, c, x1, x1 + 0.27, y0 + 0.05, y1 - 0.05, 0.82, 0.97, colors.gold, colors.brick, colors.brickShade, edge, 0.8);
  for (let i = 0; i < 3; i++) {
    const yy = y0 + 0.41 + i * 0.4;
    isoBox(ctx, c, x1 - 0.06, x1 + 0.09, yy - 0.065, yy + 0.065, 0.97, 1.08 + i * 0.025, c.paper, colors.gold, colors.stone, edge, 0.65);
  }
  const tail = x1 + 0.82;
  for (let i = 0; i < 7; i++) {
    const yy = y0 - 0.12 + (y1 - y0 + 0.24) * i / 7;
    const yEnd = yy + (y1 - y0 + 0.24) / 7;
    polyFill(ctx, c, [[x1, yy, h - 0.04], [x1, yEnd, h - 0.04], [tail, yEnd, h - 0.33], [tail, yy, h - 0.33]], i % 2 ? c.paper : colors.brick, edge, 0.65);
    polyFill(ctx, c, [[tail, yy, h - 0.33], [tail, yEnd, h - 0.33], [tail, yEnd, h - 0.46], [tail, yy, h - 0.46]], i % 2 ? colors.stone : colors.brickShade, edge, 0.55);
  }
  isoBox(ctx, c, x0 - 0.05, x1 + 0.045, y0 - 0.09, y1 + 0.09, h, h + 0.1, colors.brick, colors.brickShade, colors.brickShade, edge, 1);
  ctx.save();
  ctx.transform(IX * c.S / 100, -IY * c.S / 100, 0, c.S / 100, sxp(c, x1 + 0.015, y), syp(c, x1 + 0.015, y, 1.88));
  ctx.fillStyle = colors.brickShade;
  ctx.fillRect(-88, -17, 176, 34);
  ctx.font = `700 25px ${SERIF}`;
  ctx.fillStyle = c.paper;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CAFÉ DES HALLES', 0, 0, 162);
  ctx.restore();
  const fx = x0 + 0.24;
  ctx.beginPath();
  line3(ctx, c, fx, y + 0.63, h, fx, y + 0.63, h + 0.93);
  ctx.lineWidth = 1.35;
  ctx.strokeStyle = edge;
  ctx.stroke();
  const wave = Math.sin(t * 2.8) * 0.10;
  polyFill(ctx, c, [[fx, y + 0.63, h + 0.91], [fx, y + 1.3, h + 0.81 + wave], [fx, y + 0.63, h + 0.56]], colors.brick, edge, 0.65);
}

function drawTerrace(ctx: CanvasRenderingContext2D, c: Cam, colors: Colors, x: number, y: number, t: number) {
  const border = inkA(c, 0.65);
  ctx.beginPath();
  line3(ctx, c, x, y, 0, x, y, 2.39);
  ctx.lineWidth = Math.max(1, c.S * 0.044);
  ctx.strokeStyle = border;
  ctx.stroke();
  const r = 0.83;
  groundEllipse(ctx, c, x + 0.3, y + 0.31, 0.02, r * 0.86);
  ctx.fillStyle = inkA(c, 0.10);
  ctx.fill();
  groundEllipse(ctx, c, x, y, 0.71, 0.53);
  ctx.fillStyle = colors.gold;
  ctx.fill();
  ctx.stroke();
  for (const dir of [-1, 1]) {
    const yy = y + dir * 0.62;
    isoBox(ctx, c, x - 0.22, x + 0.25, yy - 0.125, yy + 0.125, 0.34, 0.40, colors.stone, colors.brickShade, colors.brickShade, border, 0.75);
    ctx.beginPath();
    line3(ctx, c, x, yy, 0, x, yy, 0.62);
    ctx.stroke();
  }
  const z = 2.22 + Math.sin(t * 1.2) * 0.018;
  for (let i = 0; i < 12; i++) {
    const a = i * TAU / 12, b = a + TAU / 12;
    polyFill(ctx, c, [[x, y, z + 0.38], [x + Math.cos(a) * r, y + Math.sin(a) * r, z], [x + Math.cos(b) * r, y + Math.sin(b) * r, z]], i % 2 ? c.paper : colors.brick, border, 0.74);
  }
}

function drawPennants(ctx: CanvasRenderingContext2D, c: Cam, colors: Colors, x: number, y: number, t: number) {
  const len = 5.5;
  const height = (k: number) => 2.78 - Math.sin(k * Math.PI) * 0.34;
  ctx.beginPath();
  line3(ctx, c, x, y, 0, x, y, height(0));
  line3(ctx, c, x + len, y, 0, x + len, y, height(1));
  ctx.moveTo(sxp(c, x, y), syp(c, x, y, height(0)));
  for (let i = 1; i <= 16; i++) ctx.lineTo(sxp(c, x + i * len / 16, y), syp(c, x + i * len / 16, y, height(i / 16)));
  ctx.strokeStyle = inkA(c, 0.68);
  ctx.lineWidth = 1.1;
  ctx.stroke();
  for (let i = 1; i <= 9; i++) {
    const k = i / 10, fx = x + k * len, z = height(k);
    const flutter = 0.12 * Math.sin(t * 4.5 + i * 0.8);
    polyFill(ctx, c, [[fx - 0.15, y, z], [fx + 0.15, y, z], [fx + flutter, y + 0.07, z - 0.36]], i % 3 === 0 ? colors.gold : i % 3 === 1 ? colors.brick : colors.leafDark, inkA(c, 0.29), 0.6);
  }
}
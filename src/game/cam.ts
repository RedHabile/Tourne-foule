export const IX = 0.8660254;
export const IY = 0.5;
export const TAU = Math.PI * 2;
export const SERIF = 'Georgia, "Times New Roman", serif';
export const SANS = 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

export interface Cam {
  S: number;
  cx: number;
  cy: number;
  W: number;
  H: number;
  ink: string;
  paper: string;
  inkRGB: string;
}

export const sxp = (c: Cam, x: number, y: number) => c.cx + (x - y) * IX * c.S;
export const syp = (c: Cam, x: number, y: number, z: number) => c.cy + (x + y) * IY * c.S - z * c.S;
export const inkA = (c: Cam, a: number) => `rgba(${c.inkRGB},${a})`;

export function polyPath(ctx: CanvasRenderingContext2D, c: Cam, pts: number[][]) {
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const x = sxp(c, p[0], p[1]);
    const y = syp(c, p[0], p[1], p[2]);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

export function polyFill(ctx: CanvasRenderingContext2D, c: Cam, pts: number[][], fill: string, stroke?: string, lw = 1.2) {
  polyPath(ctx, c, pts);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

export function line3(ctx: CanvasRenderingContext2D, c: Cam, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
  ctx.moveTo(sxp(c, x0, y0), syp(c, x0, y0, z0));
  ctx.lineTo(sxp(c, x1, y1), syp(c, x1, y1, z1));
}

/** Vertical box; draws top, left (+y) and right (+x) faces. */
export function isoBox(
  ctx: CanvasRenderingContext2D,
  c: Cam,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  z0: number,
  z1: number,
  top: string,
  left: string,
  right: string,
  stroke: string,
  lw = 1.2,
) {
  polyFill(ctx, c, [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], left, stroke, lw);
  polyFill(ctx, c, [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], right, stroke, lw);
  polyFill(ctx, c, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], top, stroke, lw);
}

/** Ground circle (radius r) at height z, as an axis-aligned ellipse. */
export function groundEllipse(ctx: CanvasRenderingContext2D, c: Cam, x: number, y: number, z: number, r: number) {
  ctx.beginPath();
  ctx.ellipse(sxp(c, x, y), syp(c, x, y, z), r * Math.SQRT2 * IX * c.S, r * Math.SQRT2 * IY * c.S, 0, 0, TAU);
}

/**
 * Facade plane (x = 0) text space, in centi-units:
 * local X = -world y * 100 (reads toward the upper-right of the screen), local Y = -world z * 100.
 */
export function facadeTransform(ctx: CanvasRenderingContext2D, c: Cam) {
  ctx.transform((IX * c.S) / 100, (-IY * c.S) / 100, 0, c.S / 100, c.cx, c.cy);
}

export function starPath(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rot: number, points = 5) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const rr = i % 2 === 0 ? r : r * 0.45;
    const a = rot + (i * Math.PI) / points;
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

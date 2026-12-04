import { facadeTransform, groundEllipse, inkA, isoBox, line3, polyFill, SANS, SERIF, sxp, syp, TAU, type Cam } from './cam';
import { approachHalfWidth, portalNumber, type PortalLayout } from './portals';

export function drawApproach(ctx: CanvasRenderingContext2D, c: Cam, gate: PortalLayout) {
  const { start, end, y, lanes } = gate;
  const half = (x: number) => approachHalfWidth(gate, x);
  const elbow = Math.min(start + 5, start + (end - start) * 0.62);
  const surface = (z: number, rim: number) => [
    [start, y - half(start) - rim, z], [elbow, y - half(elbow) - rim, z], [end, y - half(end) - rim, z],
    [end, y + half(end) + rim, z], [elbow, y + half(elbow) + rim, z], [start, y + half(start) + rim, z],
  ];
  polyFill(ctx, c, surface(0.015, 0.22), inkA(c, 0.1), inkA(c, 0.18), 1);
  polyFill(ctx, c, surface(0.03, 0), c.paper, inkA(c, 0.62), 1.4);
  polyFill(ctx, c, surface(0.031, 0), inkA(c, 0.07 + 0.013 * gate.level));

  ctx.beginPath();
  for (let x = start + 0.85; x < end - 0.25; x += 0.86) {
    line3(ctx, c, x, y - half(x), 0.04, x, y + half(x), 0.04);
  }
  ctx.strokeStyle = inkA(c, 0.13);
  ctx.lineWidth = 0.8;
  ctx.stroke();

  ctx.save();
  ctx.setLineDash([Math.max(2, c.S * 0.33), Math.max(2, c.S * 0.23)]);
  ctx.strokeStyle = inkA(c, 0.56);
  ctx.lineWidth = Math.max(1, c.S * 0.048);
  ctx.beginPath();
  for (let l = 1; l < lanes; l++) {
    const side = (l / lanes) * 2 - 1;
    ctx.moveTo(sxp(c, start, y + side * half(start)), syp(c, start, y + side * half(start), 0.05));
    ctx.lineTo(sxp(c, elbow, y + side * half(elbow)), syp(c, elbow, y + side * half(elbow), 0.05));
    ctx.lineTo(sxp(c, end, y + side * half(end)), syp(c, end, y + side * half(end), 0.05));
  }
  ctx.stroke();
  ctx.restore();

  ctx.beginPath();
  for (let x = start + 1.7; x < end - 0.45; x += 3.25) {
    for (let i = 0; i < lanes; i++) {
      const center = y + half(x) * (2 * (i + 0.5) / lanes - 1);
      ctx.moveTo(sxp(c, x + 0.26, center - 0.28), syp(c, x + 0.26, center - 0.28, 0.045));
      ctx.lineTo(sxp(c, x - 0.31, center), syp(c, x - 0.31, center, 0.045));
      ctx.lineTo(sxp(c, x + 0.26, center + 0.28), syp(c, x + 0.26, center + 0.28, 0.045));
    }
  }
  ctx.strokeStyle = inkA(c, 0.56);
  ctx.lineWidth = Math.max(1.1, c.S * 0.067);
  ctx.stroke();

  for (const side of [-1, 1]) {
    const posts = Math.min(7, 3 + gate.level);
    ctx.strokeStyle = inkA(c, 0.56);
    ctx.lineWidth = Math.max(1, c.S * 0.04);
    ctx.beginPath();
    let last: [number, number] | undefined;
    for (let i = 0; i < posts; i++) {
      const x = start + 0.8 + (end - start - 1.25) * i / (posts - 1);
      const yy = y + side * (half(x) + 0.19);
      const px = sxp(c, x, yy);
      const py = syp(c, x, yy, 0.67);
      line3(ctx, c, x, yy, 0.03, x, yy, 0.67);
      if (last) {
        ctx.moveTo(last[0], last[1]);
        ctx.quadraticCurveTo((last[0] + px) / 2, (last[1] + py) / 2 + c.S * 0.14, px, py);
      }
      last = [px, py];
    }
    ctx.stroke();
  }
}

export function drawApproachLights(ctx: CanvasRenderingContext2D, c: Cam, gates: readonly PortalLayout[], t: number, jammed: boolean) {
  for (const gate of gates) {
    if (gate.level < 2) continue;
    for (let i = 0, x = gate.start + 0.9; x < gate.end; i++, x += 1.75) {
      const signal = jammed ? 0.1 : 0.2 + 0.44 * (0.5 + 0.5 * Math.cos(t * 3.5 + i * 0.68));
      ctx.fillStyle = inkA(c, signal);
      const offset = approachHalfWidth(gate, x) - 0.12;
      for (const side of [-1, 1]) {
        groundEllipse(ctx, c, x, gate.y + side * offset, 0.051, 0.075 + gate.level * 0.012);
        ctx.fill();
      }
    }
  }
}

export function drawPortalPlaque(ctx: CanvasRenderingContext2D, c: Cam, gate: PortalLayout) {
  const center = gate.height + gate.radius * 0.44 + 0.75;
  const wide = Math.max(3.75, gate.radius * 1.72);
  const z0 = center - 0.37;
  const z1 = center + 0.67;
  const y0 = gate.y - wide / 2;
  const y1 = gate.y + wide / 2;
  polyFill(ctx, c, [[0, y0, z0], [0, y1, z0], [0, y1, z1], [0, y0, z1]], c.ink, inkA(c, 0.55), 1);
  ctx.save();
  facadeTransform(ctx, c);
  ctx.translate(-gate.y * 100, -center * 100);
  const edge = -wide * 50;
  ctx.fillStyle = c.paper;
  ctx.fillRect(edge + 9, -58, 64, 85);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 40px ${SERIF}`;
  ctx.fillStyle = c.ink;
  ctx.fillText(portalNumber(gate.index), edge + 41, -13);
  ctx.fillStyle = c.paper;
  ctx.font = `700 ${Math.max(34 + gate.level * 2, Math.min(53, 790 / c.S))}px ${SERIF}`;
  ctx.fillText(gate.name.toUpperCase(), 36, -31, wide * 100 - 94);
  ctx.font = `700 ${Math.min(27, 20 + gate.level)}px ${SANS}`;
  ctx.fillText(`NIV. ${gate.level}  /  ${gate.lanes} VOIE${gate.lanes > 1 ? 'S' : ''}`, 36, 13, wide * 100 - 94);
  ctx.restore();
}

export function drawRoofDetails(ctx: CanvasRenderingContext2D, c: Cam, depth: number, half: number, z: number, gallery: boolean) {
  const border = inkA(c, 0.48);
  polyFill(ctx, c, [[-depth + 0.48, -half + 0.48, z], [-0.48, -half + 0.48, z], [-0.48, half - 0.48, z], [-depth + 0.48, half - 0.48, z]], inkA(c, 0.045), inkA(c, 0.26), 1);
  ctx.beginPath();
  for (let y = -half + 1.7; y < half - 0.8; y += 1.65) line3(ctx, c, -depth + 0.49, y, z, -0.49, y, z);
  ctx.lineWidth = 0.85;
  ctx.strokeStyle = inkA(c, 0.12);
  ctx.stroke();
  for (const side of [-1, 1]) {
    const xc = -depth * 0.28;
    const yc = side * Math.min(half * 0.72, half - 2.1);
    const y0 = yc - (gallery ? 1.7 : 1.1);
    const y1 = yc + (gallery ? 1.7 : 1.1);
    const x0 = xc - (gallery ? 1.65 : 0.8);
    const x1 = xc + (gallery ? 1.65 : 0.8);
    isoBox(ctx, c, x0, x1, y0, y1, z, z + 0.22, c.paper, inkA(c, 0.12), inkA(c, 0.25), border, 1);
    const rise = z + (gallery ? 0.96 : 0.59);
    polyFill(ctx, c, [[x0, y1, z + 0.22], [xc, y1, rise], [x1, y1, z + 0.22]], inkA(c, 0.19), border, 1);
    polyFill(ctx, c, [[xc, y0, rise], [xc, y1, rise], [x1, y1, z + 0.22], [x1, y0, z + 0.22]], inkA(c, 0.29), border, 1);
    polyFill(ctx, c, [[x0, y0, z + 0.22], [x0, y1, z + 0.22], [xc, y1, rise], [xc, y0, rise]], inkA(c, 0.13), border, 1);
    ctx.beginPath();
    for (let y = y0 + 0.34; y < y1 - 0.1; y += 0.49) {
      ctx.moveTo(sxp(c, x0, y), syp(c, x0, y, z + 0.22));
      ctx.lineTo(sxp(c, xc, y), syp(c, xc, y, rise));
      ctx.lineTo(sxp(c, x1, y), syp(c, x1, y, z + 0.22));
    }
    ctx.strokeStyle = border;
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }
  if (gallery) {
    for (const y of [-half + 1.08, half - 1.08]) {
      for (let x = -depth + 1.2; x < -0.9; x += 2.65) {
        groundEllipse(ctx, c, x, y, z + 0.045, 0.26);
        ctx.fillStyle = inkA(c, 0.28);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(sxp(c, x, y), syp(c, x, y, z + 0.47), Math.max(1.4, c.S * 0.23), 0, TAU);
        ctx.fillStyle = c.paper;
        ctx.fill();
        ctx.stroke();
      }
    }
  }
}
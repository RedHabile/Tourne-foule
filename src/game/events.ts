import type { Game } from './engine';
import { fmt, rand } from './constants';
import type { Actor, PathPoint, PersonKind } from './types';

export const EVENT_THRESH = {
  courier: 150,
  bus: 400,
  idol: 700,
  robot: 1200,
  subway: 2500,
  guide: 4000,
  tram: 30_000,
  parade: 60_000,
  plane: 1_000_000,
} as const;

type EventKey = keyof typeof EVENT_THRESH;

const FIRST: Record<EventKey, number> = {
  courier: 5,
  bus: 4,
  idol: 7,
  robot: 9,
  subway: 0,
  guide: 7,
  tram: 7,
  parade: 9,
  plane: 7,
};
const INTERVAL: Record<EventKey, [number, number]> = {
  courier: [38, 65],
  bus: [32, 55],
  idol: [50, 85],
  robot: [65, 100],
  subway: [0, 0],
  guide: [55, 85],
  tram: [65, 95],
  parade: [75, 110],
  plane: [50, 80],
};
const ORDER: EventKey[] = ['courier', 'bus', 'idol', 'robot', 'subway', 'guide', 'tram', 'parade', 'plane'];

export class EventDirector {
  private timers: Partial<Record<EventKey, number>> = {};
  private subwayT = 10;
  subwayBuilt = false;
  private g: Game;

  constructor(g: Game) {
    this.g = g;
  }

  reset() {
    this.timers = {};
    this.subwayT = 10;
    this.subwayBuilt = false;
  }

  get subwayUnlocked() {
    return this.g.state.humanityIn >= EVENT_THRESH.subway;
  }

  update(dt: number) {
    const g = this.g;
    const h = g.state.humanityIn;
    for (const key of ORDER) {
      if (key === 'subway' || h < EVENT_THRESH[key]) continue;
      let t = this.timers[key];
      if (t === undefined) t = FIRST[key] * (g.mode.id === 'marathon' ? 0.58 : 1);
      t -= dt;
      if (t <= 0) {
        this.trigger(key);
        const [a, b] = INTERVAL[key];
        const eventPace = g.mode.id === 'marathon' ? 0.58 : 1;
        t = (a + Math.random() * (b - a)) * eventPace;
      }
      this.timers[key] = t;
    }

    if (h >= EVENT_THRESH.subway) {
      if (!this.subwayBuilt) {
        this.subwayBuilt = true;
        g.toast('Bouche de métro ouverte', 'Le métro débarque ses voyageurs au coin de la rue.');
        g.audio.bell();
      }
      this.subwayT -= dt;
      if (this.subwayT <= 0) {
        const n = Math.floor(rand(10, 22));
        for (let i = 0; i < n; i++) {
          g.spawnAt(5.4 + rand(-0.5, 0.5), g.W + 1 + rand(-0.4, 0.2), Math.random() < 0.2 ? 'child' : 'normal');
        }
        g.burst(5.4, g.W + 1, 0.9, 'dust', 5);
        this.subwayT = rand(16, 24) * (g.mode.id === 'marathon' ? 0.62 : 1);
      }
    }

    this.updateVehicles(dt);
    this.updateActors(dt);
    this.updatePlane(dt);
  }

  trigger(key: string) {
    this.doTrigger(key as EventKey);
  }

  private doTrigger(key: EventKey) {
    const g = this.g;
    switch (key) {
      case 'bus':
      case 'tram':
        this.spawnVehicle(key);
        break;
      case 'courier':
        g.actors.push({
          kind: 'courier',
          x: -28,
          y: g.W + 5.5,
          path: [
            { x: g.R + 3.4, y: g.W + 3.3 },
          ],
          phase: 'arrive',
          t: 0,
          done: false,
          facing: 1,
        });
        g.toast('Coursier en approche', 'Une livraison pour la boutique.');
        break;
      case 'robot':
        g.actors.push({
          kind: 'robot',
          x: 48,
          y: -g.W - 2.6,
          path: [
            { x: g.R + 1.3, y: -g.W - 2.6 },
            { x: g.R + 0.9, y: -1.5 },
          ],
          phase: 'arrive',
          t: 0,
          done: false,
          facing: -1,
        });
        break;
      case 'idol':
      case 'guide':
      case 'parade':
        this.spawnVIP(key);
        break;
      case 'plane':
        if (!g.plane && g.viewport.w > 0) {
          g.plane = {
            t: 0,
            x: g.viewport.w + 140,
            y: Math.max(96, g.viewport.h * 0.17),
            speed: (g.viewport.w + 300) / 8.5,
            dropped: 0,
            dropT: 0,
          };
          g.toast('Avion signalé', 'Des visiteurs sautent en parachute au-dessus de la place.');
          g.audio.bell();
        }
        break;
      default:
        break;
    }
  }

  private spawnVehicle(kind: 'bus' | 'tram') {
    const g = this.g;
    if (g.vehicles.some((v) => v.phase !== 'leave')) {
      this.timers[kind] = 9;
      return;
    }
    const tram = kind === 'tram';
    const n = tram ? 24 + Math.floor(Math.random() * 12) : 10 + Math.floor(Math.random() * 8);
    g.vehicles.push({
      kind,
      x: -32,
      y: g.W + 5.5,
      dir: 1,
      speed: tram ? 9 : 7,
      phase: 'arrive',
      t: 0,
      unloadLeft: n,
      unloadT: 0,
      len: tram ? 3.8 : 4.8,
      w: tram ? 1.8 : 2,
      h: tram ? 2 : 2.2,
      stopX: tram ? 12 : 10,
      cars: tram ? 2 : 1,
    });
    g.state.stats.buses++;
    g.toast(tram ? 'Tramway à l’arrêt' : 'Le bus arrive !', `${n} voyageurs descendent.`);
    g.audio.horn();
  }

  private spawnVIP(kind: 'idol' | 'guide' | 'parade') {
    const g = this.g;
    const list: { kind: PersonKind; feeMul: number }[] = [];
    if (kind === 'idol') {
      list.push({ kind: 'idol', feeMul: 25 });
      for (let i = 0; i < 8; i++) list.push({ kind: 'fan', feeMul: 5 });
      g.toast('Une idole arrive !', 'Ses fans paient 5× le tarif.');
      g.audio.bell();
      g.state.stats.idols++;
    } else if (kind === 'guide') {
      list.push({ kind: 'guide', feeMul: 4 });
      for (let i = 0; i < 10; i++) list.push({ kind: 'tourist', feeMul: 1.5 });
      g.toast('Visite guidée', 'Un guide amène un groupe de touristes.');
    } else {
      for (let i = 0; i < 14; i++) list.push({ kind: 'parader', feeMul: 2.5 });
      g.toast('Défilé du festival', 'Le cortège paie 2,5× le tarif.');
      g.audio.fanfare();
    }
    const y0 = -g.W - 3.2;
    for (let i = 0; i < list.length; i++) {
      const k = list[i];
      const p = g.makePerson(k.kind, 15 + i * 0.75, y0 + (i % 2) * 0.5);
      p.feeMul = k.feeMul;
      p.alpha = 0;
      g.pushPerson(p);
    }
  }

  private updateVehicles(dt: number) {
    const g = this.g;
    const list = g.vehicles;
    for (let i = list.length - 1; i >= 0; i--) {
      const v = list[i];
      if (v.phase === 'arrive') {
        v.x += v.speed * dt;
        if (v.x >= v.stopX) {
          v.x = v.stopX;
          v.phase = 'stop';
          v.t = 0;
          v.unloadT = 0.5;
        }
      } else if (v.phase === 'stop') {
        v.t += dt;
        v.unloadT -= dt;
        if (v.unloadLeft > 0 && v.unloadT <= 0) {
          v.unloadLeft--;
          v.unloadT = 0.13;
          g.spawnAt(v.x + (v.cars > 1 ? 1.9 : 1.6) + rand(-0.3, 0.3), v.y - v.w / 2 - 0.5, Math.random() < 0.2 ? 'child' : 'normal');
        } else if (v.unloadLeft <= 0 && v.t > 2.2) {
          v.phase = 'leave';
        }
      } else {
        v.x += v.speed * 1.25 * dt;
        if (v.x > 64) list.splice(i, 1);
      }
    }
  }

  private updateActors(dt: number) {
    const g = this.g;
    const list = g.actors;
    for (let i = list.length - 1; i >= 0; i--) {
      const a = list[i];
      const sp = a.kind === 'courier' ? 10.5 : 4.2;
      if (a.phase === 'leave') {
        this.followPath(a, sp, dt);
        if (a.path.length === 0) list.splice(i, 1);
        continue;
      }
      if (a.phase === 'arrive') {
        this.followPath(a, sp, dt);
        if (a.path.length === 0) {
          a.phase = 'work';
          a.t = 0;
        }
        continue;
      }
      a.t += dt;
      if (a.kind === 'courier') {
        if (!a.done && a.t > 0.7) {
          a.done = true;
          const bonus = Math.max(g.fee * 12, g.incomeShown * 8);
          g.addMoney(bonus);
          g.popup(a.x, a.y, 2.4, `Livraison  +${fmt(bonus)} $`, 'vip');
          g.burst(a.x, a.y, 1.2, 'coin', 5);
          g.audio.cash();
          g.state.stats.deliveries++;
        }
        if (a.t > 1.9) {
          a.phase = 'leave';
          a.path = [{ x: 80, y: g.W + 5.5 }];
          a.facing = 1;
        }
      } else {
        if (a.t < 2.6) {
          if (Math.random() < dt * 16) g.burst(a.x + rand(-0.2, 0.2), a.y + rand(-0.2, 0.2), rand(0.5, 1.8), 'spark', 1);
          if (Math.random() < dt * 5) g.audio.zap();
        } else {
          g.boostDoor(12, 1.5, 1.5);
          g.popup(0, 0, g.doorH + 1.4, 'Porte réparée : ×1,5 pendant 12 s', 'info');
          g.state.stats.repairs++;
          a.phase = 'leave';
          a.path = [
            { x: g.R + 1.3, y: -g.W - 2.6 },
            { x: 60, y: -g.W - 2.6 },
          ];
          a.facing = -1;
        }
      }
    }
  }

  private followPath(a: Actor, sp: number, dt: number) {
    while (a.path.length > 0 && dt > 0) {
      const p = a.path[0] as PathPoint;
      const dx = p.x - a.x;
      const dy = p.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d < 0.12) {
        a.path.shift();
        continue;
      }
      const step = Math.min(d, sp * dt);
      a.x += (dx / d) * step;
      a.y += (dy / d) * step;
      const sdx = dx - dy;
      if (Math.abs(sdx) > 0.01) a.facing = sdx > 0 ? 1 : -1;
      dt -= step / sp;
      if (step < d) break;
    }
  }

  private updatePlane(dt: number) {
    const g = this.g;
    const pl = g.plane;
    if (!pl) return;
    pl.t += dt;
    pl.x -= pl.speed * dt;
    pl.dropT -= dt;
    const inZone = pl.x < g.viewport.w * 0.8 && pl.x > g.doorScreen.x + g.S * 5;
    if (inZone && pl.dropped < 10 && pl.dropT <= 0) {
      pl.dropT = 0.26;
      pl.dropped++;
      const w = g.screenToWorld(pl.x, pl.y + 16 * g.S);
      const p = g.makePerson(Math.random() < 0.25 ? 'child' : 'normal', w.x + rand(-0.6, 0.6), w.y + rand(-0.6, 0.6));
      p.state = 'parachuting';
      p.z = 16 + rand(0, 2.5);
      g.pushPerson(p);
      g.state.stats.parachutes++;
    }
    if (pl.x < -180) g.plane = null;
  }
}

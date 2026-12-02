import { useEffect, useRef } from 'react';
import type { Game } from '../game/engine';
import { renderGame } from '../game/render';

export function GameCanvas({ game }: { game: Game }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let raf = 0;
    let last = performance.now();
    let errored = false;
    let crowdTimer = 0;

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
      game.viewport = { ...game.viewport, w, h, dpr };
    };
    resize();
    window.addEventListener('resize', resize);

    const loop = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      try {
        // foule immense : la simulation de la file passe à ~30 Hz, le rendu à ~30 fps
        const many = game.queue.length > 900;
        const step = many ? 1 / 30 : 1 / 60;
        if (many) {
          crowdTimer += dt;
          if (crowdTimer >= step) {
            game.update(crowdTimer);
            crowdTimer = 0;
            renderGame(ctx, game);
          }
        } else {
          game.update(dt);
          renderGame(ctx, game);
        }
      } catch (e) {
        if (!errored) {
          errored = true;
          console.error(e);
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    const onVis = () => {
      if (document.hidden) game.save();
    };
    document.addEventListener('visibilitychange', onVis);

    const pd = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const r = canvas.getBoundingClientRect();
      game.pointerDown(e.clientX - r.left, e.clientY - r.top);
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    };
    const pm = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      game.pointerMove(e.clientX - r.left, e.clientY - r.top);
    };
    const pu = () => game.pointerUp();
    canvas.addEventListener('pointerdown', pd);
    window.addEventListener('pointermove', pm);
    window.addEventListener('pointerup', pu);
    window.addEventListener('pointercancel', pu);

    const kd = (e: KeyboardEvent) => {
      if (game.uiDialog === 'ranking') return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(e.key)) e.preventDefault();
      const k = e.key.toLowerCase();
      if (k === 'escape' || k === 'p') {
        if (e.repeat) return;
        if (!game.state.started) return;
        if (game.uiDialog) game.setDialog(null);
        else game.setPaused(!game.paused);
        return;
      }
      if (k === 'a' && game.adminUnlocked && !e.repeat) {
        window.dispatchEvent(new CustomEvent('rr-admin'));
        return;
      }
      if (k === 'm') {
        if (!e.repeat) game.updateSettings({ muted: !game.settings.muted });
        return;
      }
      if (e.repeat && !e.key.startsWith('Arrow')) return;
      game.audio.unlock();
      game.keyDown(e.key);
    };
    const ku = (e: KeyboardEvent) => game.keyUp(e.key);
    const releaseControls = () => {
      game.keySpin = 0;
      game.pointerUp();
    };
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    window.addEventListener('blur', releaseControls);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVis);
      canvas.removeEventListener('pointerdown', pd);
      window.removeEventListener('pointermove', pm);
      window.removeEventListener('pointerup', pu);
      window.removeEventListener('pointercancel', pu);
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
      window.removeEventListener('blur', releaseControls);
    };
  }, [game]);

  return <canvas ref={ref} className="absolute inset-0 block touch-none select-none" style={{ cursor: 'grab' }} aria-label="Scène du jeu" />;
}

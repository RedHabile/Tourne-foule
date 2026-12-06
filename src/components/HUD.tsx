import type { ReactNode } from 'react';
import type { Game } from '../game/engine';
import { GAME_NAME } from '../game/brand';
import { HUMANITY, STAGES, clamp, fmt, fmtFull, fmtMoney } from '../game/constants';
import { cn } from '../utils/cn';
import { IconMoon, IconMute, IconPanel, IconPause, IconPlay, IconRefresh, IconSound, IconSun, IconTrophy } from './icons';

interface Props {
  game: Game;
  onOpenReopen: (tab: 'perks' | 'reopen') => void;
  onOpenLevels: () => void;
  onOpenRanking: () => void;
  panelVisible: boolean;
}

export function HUD({ game, onOpenReopen, onOpenLevels, onOpenRanking, panelVisible }: Props) {
  const s = game.state;
  const settings = game.settings;
  const progress = clamp(Math.log10(1 + s.humanityIn) / Math.log10(1 + HUMANITY), 0, 1);
  const contract = game.contractDef;
  const compactPeople = (value: number) => {
    if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1).replace('.', ',')} Md`;
    if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace('.', ',')} M`;
    if (value >= 10_000) return `${(value / 1_000).toFixed(1).replace('.', ',')} k`;
    return value.toLocaleString('fr-FR');
  };
  return (
    <header className="absolute top-0 left-0 right-0 h-16 z-10 flex items-center gap-2 sm:gap-3 md:gap-5 px-3 md:px-5 border-b border-[rgba(var(--ink-rgb),0.14)] bg-[rgba(var(--paper-rgb),0.88)] backdrop-blur-md">
      <button
        type="button"
        onClick={onOpenLevels}
        title="Niveaux et progression"
        aria-label="Niveaux et progression"
        className="group min-w-0 shrink-0 flex items-center gap-2.5 text-left cursor-pointer"
      >
        <span className="flex flex-col items-center justify-center w-9 h-9 md:w-10 md:h-10 rounded-md bg-[var(--ink)] text-[var(--paper)] leading-none shrink-0">
          <span className="text-[8px] tracking-[0.12em] opacity-80">NIV.</span>
          <span className="font-bold text-[14px] md:text-[16px] tabular">{game.level}</span>
        </span>
        <span className="min-w-0">
          <span className="block font-serif-d font-bold tracking-[-0.02em] text-[13px] md:text-[17px] leading-none whitespace-nowrap">{GAME_NAME}</span>
          <span className="block text-[10px] md:text-[11px] uppercase tracking-[0.12em] opacity-70 mt-1 truncate max-w-[76px] sm:max-w-[150px] md:max-w-[220px] group-hover:opacity-100">
            {game.mode.name}
            <span className="hidden sm:inline"> · {STAGES[game.stageIdx].name}{contract ? ` · ${contract.name}` : ''}</span>
          </span>
        </span>
      </button>

      <div className="flex-1 min-w-0 sm:hidden flex items-center justify-center">
        <div className="rr-money-display rr-money-mobile tabular">
          <span className="rr-money-symbol" aria-hidden="true">$</span>
          <span className="rr-money-copy">
            <span className="rr-money-label">Trésorerie</span>
            <strong className="rr-money-value">{fmtMoney(s.money)}</strong>
          </span>
        </div>
      </div>
      <div className="flex-1 hidden sm:flex items-center justify-center gap-4 md:gap-6 min-w-0">
        <div className="flex flex-col items-end leading-tight tabular min-w-0 flex-1 max-w-[min(48vw,560px)]">
          <div className="w-full flex items-baseline justify-end gap-2 min-w-0 whitespace-nowrap">
            <strong className="font-bold text-[16px] md:text-[24px] tracking-tight tabular-nums">
              {compactPeople(s.humanityIn)}
            </strong>
            <span className="hidden lg:inline shrink-0 text-[11px] font-normal opacity-60">personnes</span>
          </div>
          <div className="w-full max-w-full h-[4px] bg-[rgba(var(--ink-rgb),0.15)] rounded mt-1 overflow-hidden">
            <div className="h-full bg-[var(--ink)] transition-[width] duration-300" style={{ width: `${(progress * 100).toFixed(1)}%` }} />
          </div>
          <button type="button" onClick={onOpenLevels} className="hidden sm:flex items-center gap-1 text-[10px] md:text-[11px] opacity-70 hover:opacity-100 mt-0.5 whitespace-nowrap cursor-pointer">
            {game.nextStage ? (
              <>
                Niv. {game.level} → <b className="font-semibold">Niv. {game.level + 1} · {game.nextStage.name}</b>
                <span className="opacity-80">({fmt(game.levelEntriesLeft)} restantes)</span>
              </>
            ) : (
              <>Niveau maximum atteint · vers l’humanité entière</>
            )}
          </button>
        </div>
        <div className="rr-money-display rr-money-desktop tabular shrink-0">
          <span className="rr-money-symbol" aria-hidden="true">$</span>
          <span className="rr-money-copy">
            <span className="rr-money-label">Trésorerie</span>
            <strong className="rr-money-value">{fmtMoney(s.money)}</strong>
            <span className="rr-money-income">+{fmt(game.incomeShown)} $/s</span>
          </span>
        </div>
      </div>

      {game.combo >= 2 && (
        <div className="combo-badge hidden sm:flex flex-col items-center mr-1" key={game.combo}>
          <div className="font-serif-d font-bold leading-none text-[17px] md:text-[21px] whitespace-nowrap">COMBO ×{game.combo}</div>
          <div className="w-[86px] h-[3px] bg-[rgba(var(--ink-rgb),0.2)] mt-1 rounded overflow-hidden">
            <div className="h-full bg-[var(--ink)]" style={{ width: `${Math.min(100, (game.comboT / Math.max(0.5, game.comboWindow)) * 100)}%` }} />
          </div>
        </div>
      )}
      <div className="flex items-center gap-1.5 md:gap-2 shrink-0">
        <SpeedGauge game={game} />
        <IconButton label={settings.muted ? 'Activer le son (M)' : 'Couper le son (M)'} onClick={() => game.updateSettings({ muted: !settings.muted })}>
          {settings.muted ? <IconMute /> : <IconSound />}
        </IconButton>
        <IconButton
          label={settings.theme === 'light' ? 'Thème sombre' : 'Thème clair'}
          onClick={() => game.updateSettings({ theme: settings.theme === 'light' ? 'dark' : 'light' })}
          className="hidden sm:inline-flex"
        >
          {settings.theme === 'light' ? <IconMoon /> : <IconSun />}
        </IconButton>
        <IconButton label={panelVisible ? 'Masquer le panneau' : 'Afficher le panneau'} onClick={() => game.updateSettings({ panelOpen: !settings.panelOpen })} className="hidden md:inline-flex">
          <IconPanel />
        </IconButton>
        <IconButton label="Avantages et contrats" onClick={() => onOpenReopen('perks')} badge={game.canReopen} className="hidden sm:inline-flex">
          <IconRefresh />
        </IconButton>
        <IconButton label="Classement" onClick={onOpenRanking}>
          <IconTrophy />
        </IconButton>
        {s.started && (
          <IconButton label={game.paused ? 'Reprendre (Échap)' : 'Pause (Échap)'} onClick={() => game.setPaused(!game.paused)}>
            {game.paused ? <IconPlay /> : <IconPause />}
          </IconButton>
        )}
      </div>
    </header>
  );
}

function IconButton({ label, onClick, children, badge, className }: { label: string; onClick: () => void; children: ReactNode; badge?: boolean; className?: string }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      className={cn('relative inline-flex items-center justify-center w-9 h-9 md:w-10 md:h-10 rounded-full border border-[rgba(var(--ink-rgb),0.22)] bg-transparent text-[var(--ink)] transition hover:bg-[rgba(var(--ink-rgb),0.07)] active:scale-95 cursor-pointer', className)}
    >
      {children}
      {badge && <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[var(--ink)] border-2 border-[var(--paper)]" />}
    </button>
  );
}

function SpeedGauge({ game }: { game: Game }) {
  // Show the linear speed at the outer edge of the largest installed turnstile.
  // omega is in rad/s and radius in metres, so multiply by 3.6 for km/h.
  const radius = game.maxPortalRadius;
  const speedKmh = Math.abs(game.omega) * radius * 3.6;
  const limitKmh = game.flingOmega * radius * 3.6;
  const maxKmh = game.handCap * radius * 3.6;
  const frac = clamp(speedKmh / Math.max(0.01, maxKmh), 0, 1);
  const t = clamp(limitKmh / Math.max(0.01, maxKmh), 0.05, 1);
  const over = speedKmh > limitKmh;
  return (
    <div className="hidden lg:flex flex-col items-center w-[104px]" title="Vitesse périphérique du portique et seuil d'éjection">
      <div className={cn('text-[10px] uppercase tracking-[0.12em]', over ? 'font-bold' : 'opacity-70')}>{over ? 'Trop vite !' : 'Vitesse'}</div>
      <div className="relative w-full h-[6px] rounded bg-[rgba(var(--ink-rgb),0.15)] mt-1">
        <div className={cn('h-full rounded transition-[width] duration-100', over && 'stripes')} style={{ width: `${(frac * 100).toFixed(0)}%`, background: over ? undefined : 'var(--ink)' }} />
        <div className="absolute -top-[3px] h-[12px] w-[2px] bg-[var(--ink)]" style={{ left: `${(t * 100).toFixed(0)}%` }} />
      </div>
      <div className="text-[10px] opacity-60 mt-0.5 tabular">{speedKmh.toFixed(1).replace('.', ',')} km/h</div>
    </div>
  );
}

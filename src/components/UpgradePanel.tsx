import { useEffect, useState, type ComponentType } from 'react';
import type { Game } from '../game/engine';
import type { UpgradeDef } from '../game/constants';
import { BLADES, LEVEL_ENERGY, STAGES, STAGE_MULT, UPGRADES, clamp, fmtFull, fmtMoney, motorSpeed } from '../game/constants';
import { MAX_PORTALS, MAX_PORTAL_LEVEL, PORTAL_BUILD_LEVELS, PORTAL_NAMES, PORTAL_TIERS, portalNumber, type PortalLayout } from '../game/portals';
import { cn } from '../utils/cn';
import { IconBlades, IconChevron, IconDoor, IconExit, IconExpand, IconGear, IconMegaphone, IconRotate, IconTicket, IconUsers, IconZap } from './icons';

const ICONS: Record<string, ComponentType<{ size?: number }>> = {
  promotion: IconMegaphone,
  fees: IconTicket,
  gears: IconGear,
  auto: IconRotate,
  doorSize: IconExpand,
  blades: IconBlades,
  groups: IconUsers,
  maintenance: IconGear,
  portals: IconDoor,
  exit: IconExit,
};

interface Props {
  game: Game;
  compact: boolean;
  onOpenReopen: (tab: 'perks' | 'reopen') => void;
  onOpenLevels: () => void;
}

export function UpgradePanel({ game, compact, onOpenReopen, onOpenLevels }: Props) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<'portals' | 'upgrades'>('portals');
  const affordable = UPGRADES.filter((d) => game.canBuyUpgrade(d.id)).length;
  const unlocked = game.unlockedBlades;
  const tutorialStep = game.state.tutorialStep;
  useEffect(() => {
    if (compact && tutorialStep === 'turn') setOpen(false);
  }, [compact, tutorialStep]);
  useEffect(() => {
    if (!compact) return;
    const reserve = () => { game.viewport.bottomInset = open ? 56 + Math.round(window.innerHeight * 0.54) : 56; };
    reserve();
    window.addEventListener('resize', reserve);
    return () => {
      game.viewport.bottomInset = 0;
      window.removeEventListener('resize', reserve);
    };
  }, [compact, game, open]);

  const content = (
    <>
      <nav aria-label="Gestion du magasin" className="grid grid-cols-2 border-b border-[rgba(var(--ink-rgb),0.15)] shrink-0 px-3">
        <button type="button" onClick={() => setView('portals')} aria-pressed={view === 'portals'} className={cn('rr-shop-tab', view === 'portals' && 'is-active')}>
          <IconDoor size={16} /> Portiques
        </button>
        <button type="button" onClick={() => setView('upgrades')} aria-pressed={view === 'upgrades'} className={cn('rr-shop-tab', view === 'upgrades' && 'is-active')}>
          <IconGear size={16} /> Améliorations
        </button>
      </nav>
      {view === 'portals' ? (
        <PortalCatalog game={game} />
      ) : (
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        <p className="px-1 pt-1 text-[11px] opacity-70">Touches 1 à 9 · {affordable} amélioration{affordable === 1 ? '' : 's'} accessible{affordable === 1 ? '' : 's'}</p>
        <button
          type="button"
          onClick={onOpenLevels}
          className="w-full text-left rounded-lg border border-[rgba(var(--ink-rgb),0.28)] bg-[rgba(var(--ink-rgb),0.04)] p-3 transition hover:border-[var(--ink)] cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] opacity-70">Niveau {game.level} / {game.maxLevel}</span>
            <span className="text-[11px] opacity-70 tabular">{Math.round(game.levelProgress * 100)} %</span>
          </div>
          <div className="font-semibold text-[14px] mt-0.5">{STAGES[game.stageIdx].name}</div>
          <div className="h-[4px] rounded bg-[rgba(var(--ink-rgb),0.15)] mt-2 overflow-hidden">
            <div className="h-full bg-[var(--ink)] transition-[width] duration-300" style={{ width: `${(game.levelProgress * 100).toFixed(1)}%` }} />
          </div>
          <div className="text-[11.5px] opacity-75 mt-1.5 leading-snug">
            {game.nextStage
              ? <>Prochain : <b>{game.nextStage.name}</b> à {fmtFull(game.nextStage.min)} entrées. Récompenses : flux et prix ×{STAGE_MULT.toFixed(2).replace('.', ',')}, +{LEVEL_ENERGY} énergie.</>
              : <>Dernier niveau. Objectif final : {fmtFull(8_200_000_000)} entrées.</>}
          </div>
        </button>
        {UPGRADES.map((d) => (
          <UpgradeCard key={d.id} game={game} def={d} />
        ))}
        {unlocked.length > 1 && (
          <div className="rounded-lg border border-[rgba(var(--ink-rgb),0.18)] p-3">
            <div className="text-[12px] font-semibold mb-2">Type de lames</div>
            <div className="flex flex-wrap gap-1.5">
              {unlocked.map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => game.selectBlade(b)}
                  className={cn(
                    'rounded-full border px-3 py-1 text-[12px] transition cursor-pointer',
                    b === game.state.blade ? 'bg-[var(--ink)] text-[var(--paper)] border-[var(--ink)]' : 'border-[rgba(var(--ink-rgb),0.3)] hover:bg-[rgba(var(--ink-rgb),0.07)]',
                  )}
                >
                  {BLADES[b].name}
                </button>
              ))}
            </div>
            <p className="text-[12px] opacity-75 mt-2 leading-snug">{game.bladeDef.desc}</p>
          </div>
        )}
      </div>
      )}
      {(!compact || view === 'upgrades') && <div className="p-3 border-t border-[rgba(var(--ink-rgb),0.1)] bg-[rgba(var(--ink-rgb),0.035)] shrink-0 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[13px] font-semibold">
            <IconZap size={16} />
            Énergie de rotation
            <span className="tabular">{game.state.spin}</span>
          </div>
          <button type="button" className="btn-ghost rounded-full px-3 py-1 text-[12px]" onClick={() => onOpenReopen('perks')}>
            Avantages & contrats
          </button>
        </div>
        <button
          type="button"
          disabled={!game.canReopen}
          onClick={() => onOpenReopen('reopen')}
          className="btn-primary w-full rounded-lg py-2 text-[13px] font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {game.canReopen ? `Réouvrir l'entreprise · +${game.reopenEnergy} énergie` : `Réouverture après ${fmtFull(game.reopenMinimum)} entrées (${fmtFull(game.state.runAdmitted)})`}
        </button>
      </div>}
    </>
  );

  if (compact) {
    return (
      <div className="absolute left-0 right-0 bottom-0 z-10 flex flex-col-reverse">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="h-14 flex items-center justify-between px-4 border-t border-[rgba(var(--ink-rgb),0.14)] bg-[rgba(var(--paper-rgb),0.94)] backdrop-blur-md font-semibold text-[14px] cursor-pointer"
        >
          <span>
            Gestion du magasin <span className="text-[12px] font-normal opacity-70">· {game.totalLanes} voie{game.totalLanes > 1 ? 's' : ''}</span>
          </span>
          <IconChevron size={18} className={cn('transition-transform', open && 'rotate-180')} />
        </button>
        {open && (
          <div className="h-[54vh] flex flex-col bg-[var(--paper)] border-t border-[rgba(var(--ink-rgb),0.14)]">
            {content}
          </div>
        )}
      </div>
    );
  }

  return <aside aria-label="Gestion du magasin" className="absolute top-16 right-0 bottom-0 w-[320px] z-10 flex flex-col border-l border-[rgba(var(--ink-rgb),0.14)] bg-[rgba(var(--paper-rgb),0.97)] backdrop-blur-md">{content}</aside>;
}

function PortalCatalog({ game }: { game: Game }) {
  const overview = !!game.settings.overview;
  const gates = game.portalLayout;
  return (
    <section aria-label="Plan des entrées" className="flex-1 overflow-y-auto min-h-0 px-4 pb-4">
      <div className="pt-4 pb-3 border-b border-[rgba(var(--ink-rgb),0.2)]">
        <div className="flex justify-between items-center text-[10px] font-bold uppercase tracking-[0.15em] opacity-70">
          Plan des entrées <span className="tabular">{portalNumber(gates.length - 1)} / {portalNumber(MAX_PORTALS - 1)}</span>
        </div>
        <div className="flex items-center justify-between gap-2 mt-1">
          <h2 className="font-serif-d leading-none text-[25px] font-bold whitespace-nowrap">Portiques</h2>
          <button
            type="button"
            aria-pressed={overview}
            title={overview ? 'Revenir à la vue des portiques' : 'Voir tout le bâtiment'}
            onClick={() => game.updateSettings({ overview: !overview })}
            className="btn-ghost rounded-md h-8 px-2 flex items-center gap-1 text-[10px] font-semibold whitespace-nowrap shrink-0"
          >
            <IconExpand size={14} /> {overview ? 'Vue rapprochée' : 'Vue d’ensemble'}
          </button>
        </div>
        <p className="mt-2 text-[12px] leading-snug opacity-75">Élargissez les voies : davantage de clients pourront entrer en même temps.</p>
      </div>
      {gates.map((gate) => <PortalStation key={gate.name} game={game} gate={gate} />)}
      {PORTAL_NAMES.slice(gates.length).map((name, n) => {
        const index = gates.length + n;
        const required = game.requiredShopLevel(PORTAL_BUILD_LEVELS[index]);
        const cost = game.admin.free ? 'Gratuit' : fmtMoney(game.portalBuildCost(index));
        const canBuild = n === 0 && game.canBuyUpgrade('portals');
        return (
          <div key={name} className="flex items-center gap-3 py-3 border-b border-[rgba(var(--ink-rgb),0.13)]">
            <span className="rr-station-no rr-station-no-empty">{portalNumber(index)}</span>
            <div className="flex-1 min-w-0">
              <div className="font-serif-d font-bold text-[15px] leading-tight">{name}</div>
              <div className="text-[10px] opacity-65 leading-tight mt-0.5">Magasin niv. {required}</div>
            </div>
            {n === 0 ? (
              <button type="button" disabled={!canBuild} onClick={() => game.buy('portals')} aria-label={`Construire ${name} (${cost})`} className="rr-station-action gap-2">
                <span>Construire</span><span className="tabular">{cost}</span>
              </button>
            ) : <span className="text-[10px] opacity-55">À construire</span>}
          </div>
        );
      })}
    </section>
  );
}

function PortalStation({ game, gate }: { game: Game; gate: PortalLayout }) {
  const next = PORTAL_TIERS[gate.level];
  const required = next ? game.requiredShopLevel(next.stage) : game.level;
  const blocked = next && game.level < required && !game.admin.free;
  return (
    <article className="border-b border-[rgba(var(--ink-rgb),0.18)] py-3.5" aria-label={`Portique ${gate.name}`}>
      <div className="flex items-center gap-2.5">
        <span className="rr-station-no">{portalNumber(gate.index)}</span>
        <div className="min-w-0 flex-1">
          <h3 className="font-serif-d text-[22px] font-bold leading-none">{gate.name}</h3>
          <p className="text-[11px] opacity-70 mt-1">Niveau {gate.level} / {MAX_PORTAL_LEVEL} · {gate.lanes} voie{gate.lanes === 1 ? '' : 's'}</p>
        </div>
        <div className="text-right leading-tight">
          <div className="tabular font-bold text-[16px]">{gate.capacity}</div>
          <div className="text-[9.5px] opacity-65">places / compartiment</div>
        </div>
      </div>
      <div className="grid gap-1 mt-2.5 h-[3px]" style={{ gridTemplateColumns: `repeat(${MAX_PORTAL_LEVEL}, 1fr)` }} aria-hidden="true">
        {PORTAL_TIERS.map((_, i) => <span key={i} className={cn('transition-colors', i < gate.level ? 'bg-[var(--ink)]' : 'bg-[rgba(var(--ink-rgb),0.13)]')} />)}
      </div>
      {next ? (
        <>
          <div className="flex justify-between gap-2 text-[10.5px] my-2 opacity-75">
            <span>Prochain : {next.lanes} voies · {game.capacity + next.seats} places</span>
            {blocked && <span className="font-semibold">Magasin niv. {required}</span>}
          </div>
          <button type="button" className="rr-station-action w-full" disabled={!game.canUpgradePortal(gate.index) || !game.state.started} onClick={() => game.buyPortalUpgrade(gate.index)}>
            <span>Agrandir {gate.name}</span>
            <span className="tabular">{game.admin.free ? 'Gratuit' : fmtMoney(game.portalUpgradeCost(gate.index))}</span>
          </button>
        </>
      ) : <p className="text-[11px] font-semibold mt-2.5">Format XXL · niveau maximal</p>}
    </article>
  );
}

function UpgradeCard({ game, def }: { game: Game; def: UpgradeDef }) {
  const lvl = game.u[def.id];
  const maxed = lvl >= def.max;
  const cost = game.upgradeCost(def.id);
  const afford = game.canBuyUpgrade(def.id);
  const next = def.id === 'blades' ? game.nextBlade : null;
  const Icon = ICONS[def.id] ?? IconGear;
  const title = def.id === 'blades' ? (next ? `Lames : ${next.name}` : 'Toutes les lames') : def.name;
  const desc = def.id === 'blades' ? (next ? next.desc : 'Toutes les lames sont installées. Choisissez votre modèle préféré.') : def.desc;
  const effect = def.id === 'portals' && !maxed
    ? `Niv. ${game.requiredShopLevel(PORTAL_BUILD_LEVELS[game.portals])} : ${PORTAL_NAMES[game.portals]}`
    : def.id === 'auto' && lvl > 0
      ? `${(Math.min(motorSpeed(lvl) * (1 + 0.2 * game.perk('motor')), 0.85 * game.flingOmega) * game.maxPortalRadius * 3.6).toFixed(1).replace('.', ',')} km/h au bord du portique`
      : def.id === 'auto'
        ? 'Rotation manuelle'
        : def.effect(lvl);
  const progress = maxed ? 1 : clamp(game.state.money / cost, 0, 1);
  return (
    <button
      type="button"
      onClick={() => game.buy(def.id)}
      disabled={!afford}
      aria-disabled={!afford}
      className={cn(
        'group relative w-full text-left rounded-lg border bg-[rgba(var(--paper-rgb),0.7)] p-3 overflow-hidden transition',
        afford ? 'border-[rgba(var(--ink-rgb),0.35)] hover:border-[var(--ink)] hover:shadow-[0_4px_14px_-6px_rgba(var(--ink-rgb),0.5)] active:scale-[0.985] cursor-pointer' : 'border-[rgba(var(--ink-rgb),0.16)] cursor-not-allowed',
      )}
    >
      <div className="flex items-start gap-3">
        <div className={cn('mt-0.5 shrink-0 w-9 h-9 rounded-md border border-[rgba(var(--ink-rgb),0.25)] flex items-center justify-center', afford ? 'bg-[var(--ink)] text-[var(--paper)]' : 'opacity-70')}>
          <Icon size={20} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex justify-between items-baseline gap-2">
            <span className="font-semibold text-[14px] leading-tight">{title}</span>
            <span className="text-[11px] opacity-70 tabular whitespace-nowrap">{def.id === 'blades' ? `${lvl}/4` : `Niv. ${lvl}/${def.max}`}</span>
          </div>
          <p className="text-[12px] leading-snug opacity-80 mt-1">{desc}</p>
          <div className="mt-2 flex justify-between items-center gap-2">
            <span className="text-[12px] font-medium truncate">{effect}</span>
            <span className={cn('text-[13px] font-bold tabular whitespace-nowrap', !afford && 'opacity-55')}>{maxed ? 'MAX' : game.admin.free ? 'Gratuit' : fmtMoney(cost)}</span>
          </div>
        </div>
      </div>
      <kbd className="absolute top-2 right-2 text-[10px] opacity-45 font-sans">{def.key}</kbd>
      <div className="absolute left-0 bottom-0 h-[3px] bg-[var(--ink)] transition-[width] duration-200" style={{ width: `${(progress * 100).toFixed(1)}%`, opacity: afford ? 1 : 0.35 }} />
    </button>
  );
}

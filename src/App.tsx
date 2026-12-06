import { Component, useEffect, useRef, useState, type ReactNode } from 'react';
import { GameCanvas } from './components/GameCanvas';
import { HUD } from './components/HUD';
import { UpgradePanel } from './components/UpgradePanel';
import { Overlays } from './components/Overlays';
import { AdminPanel, AdminTabButton } from './components/AdminPanel';
import { TutorialPanel } from './components/TutorialPanel';
import { LeaderboardDialog } from './components/LeaderboardDialog';
import { useGame } from './useGame';
import { useLeaderboard } from './useLeaderboard';
import { useAccount } from './useAccount';
import { applyTheme } from './game/theme';
import { STAGES, fmtFull } from './game/constants';
import { SAVE_KEY } from './game/constants';

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      return (
        <div className="fixed inset-0 flex items-center justify-center bg-[var(--paper)] text-[var(--ink)] p-6">
          <div className="max-w-[440px] text-center">
            <div className="font-serif-d font-bold text-[26px]">Oups, la porte s'est bloquée.</div>
            <p className="mt-2 text-[14px] opacity-80 leading-relaxed">Une erreur inattendue est survenue. Rechargez la page : votre sauvegarde est conservée.</p>
            <div className="mt-5 flex gap-2 justify-center">
              <button type="button" className="btn-primary rounded-lg px-5 py-2 font-semibold" onClick={() => window.location.reload()}>
                Recharger
              </button>
              <button
                type="button"
                className="btn-ghost rounded-lg px-5 py-2"
                onClick={() => {
                  try {
                    localStorage.removeItem(SAVE_KEY);
                  } catch {
                    /* ignore */
                  }
                  window.location.reload();
                }}
              >
                Effacer la sauvegarde
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function HintBar({ inset }: { inset: number }) {
  const items = [
    ['Clic maintenu + cercles', 'tourner la porte'],
    ['← →', 'tourner au clavier'],
    ['1 – 9', 'acheter une amélioration'],
    ['Échap', 'pause'],
  ];
  return (
    <div
      className="absolute bottom-3 left-4 z-10 hidden lg:flex items-center justify-center flex-wrap gap-x-4 gap-y-1 rounded-full border border-[rgba(var(--ink-rgb),0.18)] bg-[rgba(var(--paper-rgb),0.85)] backdrop-blur px-4 py-1.5 text-[11px]"
      style={{ right: inset + 16 }}
    >
      {items.map(([k, v]) => (
        <span key={k} className="whitespace-nowrap">
          <kbd className="font-semibold border border-[rgba(var(--ink-rgb),0.35)] rounded px-1 py-px mr-1">{k}</kbd>
          <span className="opacity-70">{v}</span>
        </span>
      ))}
    </div>
  );
}

function GameShell() {
  const game = useGame();
  const account = useAccount();
  const leaderboard = useLeaderboard(game, account.session?.access_token ?? null);
  const [w, setW] = useState(() => window.innerWidth);
  const [reopenTab, setReopenTab] = useState<'perks' | 'reopen'>('perks');
  const [adminOpen, setAdminOpen] = useState(false);

  useEffect(() => {
    // Admin permission does not automatically activate admin mode.
    // Admins can still open the panel explicitly; normal runs stay eligible.
    if (!account.isAdmin) {
      setAdminOpen(false);
      game.setAdminUnlocked(false);
    }
  }, [game, account.isAdmin]);
  const returnFromRanking = useRef<typeof game.uiDialog>(null);

  useEffect(() => {
    const r = () => setW(window.innerWidth);
    window.addEventListener('resize', r);
    return () => window.removeEventListener('resize', r);
  }, []);

  const { theme, brightness, panelOpen } = game.settings;
  useEffect(() => {
    applyTheme(theme, brightness);
  }, [theme, brightness]);

  useEffect(() => {
    const open = () => setAdminOpen((o) => !o);
    window.addEventListener('rr-admin', open);
    return () => window.removeEventListener('rr-admin', open);
  }, []);

  const wide = w >= 1024;
  const started = game.state.started;
  const inset = started && wide && panelOpen ? 320 : 0;
  useEffect(() => {
    game.viewport = { ...game.viewport, inset };
  }, [game, inset]);

  const openReopen = (tab: 'perks' | 'reopen') => {
    setReopenTab(tab);
    game.setDialog('reopen');
  };
  const openLevels = () => game.setDialog('levels');
  const openRanking = () => {
    returnFromRanking.current = game.uiDialog;
    game.setDialog('ranking');
  };

  return (
    <div className="fixed inset-0 overflow-hidden bg-[var(--paper)] text-[var(--ink)]">
      <GameCanvas game={game} />
      {started && <HUD game={game} onOpenReopen={openReopen} onOpenLevels={openLevels} onOpenRanking={openRanking} panelVisible={wide && panelOpen} />}
      {started && (!wide || panelOpen) && <UpgradePanel game={game} compact={!wide} onOpenReopen={openReopen} onOpenLevels={openLevels} />}
      {game.active && !game.jam && !adminOpen && (game.viewport.bottomInset ?? 0) <= 100 && <TutorialPanel game={game} />}
      {game.jam && (
        <div className="rr-jam-panel absolute left-1/2 -translate-x-1/2 top-[72px] z-[16] w-[min(94vw,430px)] rounded-xl border border-[rgba(var(--ink-rgb),0.4)] bg-[var(--paper)] shadow-[0_18px_40px_-20px_rgba(var(--ink-rgb),0.65)] px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 font-serif-d font-bold text-[16px] leading-none"><span className="rr-jam-indicator inline-block w-2 h-2 rounded-full bg-[var(--rr-accent)]" aria-hidden="true" />Panne : portique {game.portalLayout[game.jam.portal]?.name} bloqué</div>
              <div className="text-[12px] opacity-75 mt-1">
                Réparation automatique dans <strong className="tabular">{Math.ceil(game.jam.remaining)} s</strong>
              </div>
            </div>
            <button type="button" className="rr-jam-repair-button btn-primary rounded-lg px-3 py-2 text-[13px] font-semibold shrink-0" onClick={() => game.repairJam()}>
              Réparer
            </button>
          </div>
          <div className="h-[4px] rounded bg-[rgba(var(--ink-rgb),0.15)] mt-2 overflow-hidden">
            <div className="h-full bg-[var(--ink)] transition-[width] duration-200" style={{ width: `${(game.jam.effort / game.jam.need) * 100}%` }} />
          </div>
        </div>
      )}
      {started && !game.state.tutorialStep && <HintBar inset={inset} />}
      {started && account.isAdmin && game.adminUnlocked && !adminOpen && <AdminTabButton inset={inset} onClick={() => setAdminOpen(true)} />}
      {game.admin.showDebug && (
        <div className="absolute bottom-3 right-3 z-10 hidden md:block rounded-lg border border-[rgba(var(--ink-rgb),0.25)] bg-[rgba(var(--paper-rgb),0.9)] backdrop-blur px-3 py-2 text-[11px] tabular leading-relaxed" style={{ right: inset + 12 }}>
          <div>niv {game.level} · {STAGES[game.stageIdx].name}</div>
          <div>foule {game.crowdDisplay} · file {game.queue.length} · portiques {game.portals}</div>
          <div>flux {fmtFull(game.arrivalRate)}/s · tarif {fmtFull(game.fee)} $ · ω {game.omega.toFixed(1)}</div>
        </div>
      )}
      <Overlays game={game} leaderboard={leaderboard} account={account} reopenTab={reopenTab} onOpenAdmin={() => setAdminOpen(true)} onOpenRanking={openRanking} />
      {adminOpen && account.isAdmin && game.adminUnlocked && <AdminPanel game={game} leaderboard={leaderboard} onClose={() => setAdminOpen(false)} />}
      {game.uiDialog === 'ranking' && <LeaderboardDialog leaderboard={leaderboard} accessToken={account.session?.access_token ?? null} onClose={() => game.setDialog(returnFromRanking.current)} />}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <GameShell />
    </ErrorBoundary>
  );
}

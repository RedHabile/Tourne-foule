import { useState } from 'react';
import type { Game } from '../game/engine';
import type { Leaderboard } from '../useLeaderboard';
import { BLADES, BLADE_ORDER, CROWD_OPTIONS, PERKS, STAGES, UPGRADES, fmtFull, fmtMoney } from '../game/constants';
import { MAX_PORTAL_LEVEL, PORTAL_NAMES } from '../game/portals';
import { cn } from '../utils/cn';
import { IconClose, IconGear, IconRefresh, IconWarning } from './icons';

const TABS = ['Ressources', 'Progression', 'Porte & foule', 'Améliorations', 'Classement', 'Actions', 'Réglages'] as const;
type Tab = (typeof TABS)[number];

export function AdminPanel({ game, leaderboard, onClose }: { game: Game; leaderboard: Leaderboard; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>('Ressources');
  const [resetConfirm, setResetConfirm] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [resetMessage, setResetMessage] = useState('');
  const a = game.admin;
  const set = (patch: Partial<typeof a>) => {
    Object.assign(game.admin, patch);
    game.notify();
  };
  return (
    <div className="absolute inset-0 z-30 flex justify-end bg-[rgba(var(--ink-rgb),0.25)] backdrop-blur-[2px] fade-in">
      <div className="w-full max-w-[440px] h-full flex flex-col border-l border-[rgba(var(--ink-rgb),0.35)] bg-[var(--paper)] shadow-[-20px_0_60px_-30px_rgba(var(--ink-rgb),0.6)]">
        <div className="flex items-center gap-3 px-4 py-3 border-b border-[rgba(var(--ink-rgb),0.16)] shrink-0">
          <span className="w-9 h-9 rounded-md bg-[var(--ink)] text-[var(--paper)] flex items-center justify-center">
            <IconGear size={18} />
          </span>
          <div className="flex-1">
            <div className="font-serif-d font-bold text-[19px] leading-none">Panneau admin</div>
            <div className="text-[11px] opacity-65 mt-1">Contrôlez absolument tout. Les changements sont immédiats.</div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fermer le panneau admin">
            <IconClose size={18} />
          </button>
        </div>
        <div className="flex gap-1 px-3 pt-2 pb-2 overflow-x-auto shrink-0 border-b border-[rgba(var(--ink-rgb),0.12)]">
          {TABS.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={cn('rounded-full px-3 py-1 text-[12px] whitespace-nowrap border transition cursor-pointer', tab === t ? 'bg-[var(--ink)] text-[var(--paper)] border-[var(--ink)]' : 'border-[rgba(var(--ink-rgb),0.25)] hover:bg-[rgba(var(--ink-rgb),0.07)]')}
            >
              {t}
            </button>
          ))}
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-[13px]">
          {tab === 'Ressources' && (
            <>
              <AdminBlock title="Argent" value={fmtMoney(game.state.money)}>
                <AmountInput value={a.moneyAdd} onChange={(v) => set({ moneyAdd: v })} />
                <div className="flex flex-wrap gap-1.5">
                  <ABtn onClick={() => game.adminMoney(a.moneyAdd)}>+ Ajouter</ABtn>
                  <ABtn onClick={() => game.adminMoney(-a.moneyAdd)}>− Retirer</ABtn>
                  <ABtn onClick={() => game.adminSetMoney(a.moneyAdd)}>= Définir</ABtn>
                  <ABtn onClick={() => game.adminSetMoney(0)}>Vider</ABtn>
                  <ABtn onClick={() => game.adminSetMoney(1e15)}>1 Qa</ABtn>
                </div>
              </AdminBlock>
              <AdminBlock title="Entrées cumulées" value={`${fmtFull(game.state.humanityIn)} personnes`}>
                <AmountInput value={a.entriesAdd} onChange={(v) => set({ entriesAdd: v })} />
                <div className="flex flex-wrap gap-1.5">
                  <ABtn onClick={() => game.adminEntries(a.entriesAdd)}>+ Ajouter</ABtn>
                  <ABtn onClick={() => game.adminEntries(-a.entriesAdd)}>− Retirer</ABtn>
                  <ABtn onClick={() => game.adminEntries(8_200_000_000)}>+ 8,2 Md</ABtn>
                  <ABtn onClick={() => game.adminEntries(-8_200_000_000)}>− 8,2 Md</ABtn>
                  <ABtn onClick={() => game.adminEntries(-(game.state.humanityIn))}>Remettre à zéro</ABtn>
                </div>
              </AdminBlock>
              <AdminBlock title="Énergie de rotation" value={`${fmtFull(game.state.spin)} points`}>
                <div className="flex flex-wrap gap-1.5">
                  <ABtn onClick={() => { game.state.spin += 10; game.notify(); }}>+10</ABtn>
                  <ABtn onClick={() => { game.state.spin += 1000; game.notify(); }}>+1 000</ABtn>
                  <ABtn onClick={() => { game.state.spin = 0; game.notify(); }}>Remettre à zéro</ABtn>
                </div>
              </AdminBlock>
              <AdminBlock title="Série actuelle" value={`${fmtFull(game.state.runAdmitted)} entrées`}>
                <div className="flex flex-wrap gap-1.5">
                  <ABtn onClick={() => { game.state.runAdmitted += 1_000_000; game.notify(); }}>+ 1 M (réouverture)</ABtn>
                  <ABtn onClick={() => { game.state.runAdmitted = 0; game.notify(); }}>Remettre à zéro</ABtn>
                </div>
              </AdminBlock>
            </>
          )}

          {tab === 'Progression' && (
            <>
              <AdminBlock title="Niveau" value={`Niveau ${game.level} / ${game.maxLevel} — ${STAGES[game.stageIdx].name}`}>
                <div className="flex flex-wrap gap-1.5">
                  <ABtn onClick={() => game.adminLevel(-1)}>◀ Niveau précédent</ABtn>
                  <ABtn onClick={() => game.adminLevel(1)}>Niveau suivant ▶</ABtn>
                </div>
                <select
                  value={game.stageIdx}
                  onChange={(e) => game.adminSetStage(Number(e.target.value))}
                  className="w-full mt-1 rounded-md border border-[rgba(var(--ink-rgb),0.3)] bg-transparent px-2 py-1.5"
                >
                  {STAGES.map((s, i) => (
                    <option key={s.name} value={i} className="bg-[var(--paper)] text-[var(--ink)]">
                      Niv. {i + 1} · {s.name} ({fmtFull(game.stageThreshold(i))})
                    </option>
                  ))}
                </select>
              </AdminBlock>
              <AdminBlock title="Téléporteur de palier" value={game.nextStage ? `Prochain : ${fmtFull(game.nextStage.min)}` : 'Dernier niveau'}>
                <div className="flex flex-wrap gap-1.5">
                  <ABtn onClick={() => game.adminTrigger('levelup')}>Passer au niveau suivant</ABtn>
                  <ABtn onClick={() => game.adminSetStage(game.maxLevel - 1)}>Aller au niveau 14</ABtn>
                </div>
              </AdminBlock>
              <AdminBlock title="Réouverture" value={`${game.reopenEnergy} énergie dispo · min. ${fmtFull(game.reopenMinimum)}`}>
                <div className="flex flex-wrap gap-1.5">
                  <ABtn onClick={() => { game.state.runAdmitted = Math.max(game.state.runAdmitted, 1_000_000); game.notify(); }}>Débloquer la réouverture</ABtn>
                  <ABtn onClick={() => game.setDialog('reopen')}>Ouvrir la fenêtre</ABtn>
                </div>
              </AdminBlock>
            </>
          )}

          {tab === 'Porte & foule' && (
            <>
              <AdminBlock title="Portiques" value={`${game.portals} entrées · ${game.totalLanes} voies`}>
                <div className="flex flex-wrap gap-1.5">
                  {PORTAL_NAMES.map((name, i) => (
                    <ABtn key={name} active={game.portals === i + 1} onClick={() => game.adminSetPortals(i)}>
                      {i + 1}
                    </ABtn>
                  ))}
                </div>
              </AdminBlock>
              <AdminBlock title="Niveaux des portiques" value={`${game.totalCapacity} places dans les portes`}>
                {game.portalLayout.map((gate) => (
                  <div key={gate.name} className="flex items-center justify-between flex-wrap gap-2">
                    <span>{gate.name} · niv. {gate.level}</span>
                    <div className="flex gap-1">
                      <ABtn onClick={() => game.adminPortalRank(gate.index, gate.level - 2)}>−</ABtn>
                      <ABtn onClick={() => game.adminPortalRank(gate.index, gate.level)}>+</ABtn>
                      <ABtn onClick={() => game.adminPortalRank(gate.index, MAX_PORTAL_LEVEL - 1)}>MAX</ABtn>
                    </div>
                  </div>
                ))}
              </AdminBlock>
              <AdminBlock title="Foule à l'écran" value={`${game.crowdDisplay.toLocaleString('fr-FR')} personnes`}>
                <div className="flex flex-wrap gap-1.5">
                  <ABtn onClick={() => game.adminCrowd(-500)}>− 500</ABtn>
                  <ABtn onClick={() => game.adminCrowd(500)}>+ 500</ABtn>
                  <ABtn onClick={() => game.adminCrowd(2000)}>+ 2 000</ABtn>
                </div>
                <div className="flex flex-wrap gap-1.5 mt-1">
                  {CROWD_OPTIONS.map((c) => (
                    <ABtn key={c} active={game.crowdDisplay === c} onClick={() => { game.admin.crowd = c; game.updateSettings({ crowdCap: c }); }}>
                      {c.toLocaleString('fr-FR')}
                    </ABtn>
                  ))}
                </div>
              </AdminBlock>
              <AdminBlock title="Type de lames" value={game.bladeDef.name}>
                <div className="flex flex-wrap gap-1.5">
                  {BLADE_ORDER.map((b) => (
                    <ABtn key={b} active={game.state.blade === b} onClick={() => game.adminSetBlade(b)}>
                      {BLADES[b].name}
                    </ABtn>
                  ))}
                </div>
              </AdminBlock>
              <AdminBlock title="Multiplicateurs globaux" value="Appliquer en direct sur le flux et les prix">
                <div className="space-y-2">
                  <Slider label="Flux de visiteurs" value={a.rateMul} min={0.1} max={5} step={0.1} onChange={(v) => set({ rateMul: v })} fmt={(v) => `×${v.toFixed(1).replace('.', ',')}`} />
                  <Slider label="Droits d'entrée" value={a.feeMul} min={0.1} max={5} step={0.1} onChange={(v) => set({ feeMul: v })} fmt={(v) => `×${v.toFixed(1).replace('.', ',')}`} />
                </div>
              </AdminBlock>
            </>
          )}

          {tab === 'Améliorations' && (
            <>
              <button type="button" className="btn-primary w-full rounded-lg py-2 text-[13px] font-semibold" onClick={() => game.adminMaxAll()}>
                Tout maximiser (améliorations, lames, avantages)
              </button>
              <div className="space-y-1.5">
                {UPGRADES.map((d) => (
                  <div key={d.id} className="rounded-lg border border-[rgba(var(--ink-rgb),0.2)] px-3 py-2 flex items-center gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-[13px] truncate">{d.name}</div>
                      <div className="text-[11px] opacity-65 tabular">
                        Niveau {game.u[d.id]} / {d.max} · {fmtMoney(game.upgradeCost(d.id))}
                      </div>
                    </div>
                    <ABtn onClick={() => game.adminUpgrade(d.id, -1)}>−</ABtn>
                    <ABtn onClick={() => game.adminUpgrade(d.id, 1)}>+</ABtn>
                    <ABtn onClick={() => game.adminUpgrade(d.id, d.max)}>MAX</ABtn>
                  </div>
                ))}
              </div>
              <div className="pt-2 text-[11px] font-semibold uppercase tracking-[0.12em] opacity-65">Avantages permanents</div>
              <div className="space-y-1.5">
                {PERKS.map((p) => (
                  <div key={p.id} className="rounded-lg border border-[rgba(var(--ink-rgb),0.2)] px-3 py-2 flex items-center gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-[13px] truncate">{p.name}</div>
                      <div className="text-[11px] opacity-65 tabular">Rang {game.perk(p.id)} / {p.max}</div>
                    </div>
                    <ABtn onClick={() => game.adminSetPerk(p.id, game.perk(p.id) - 1)}>−</ABtn>
                    <ABtn onClick={() => game.adminSetPerk(p.id, game.perk(p.id) + 1)}>+</ABtn>
                    <ABtn onClick={() => game.adminSetPerk(p.id, p.max)}>MAX</ABtn>
                  </div>
                ))}
              </div>
            </>
          )}

          {tab === 'Classement' && (
            <AdminBlock title="Classement mondial" value="Action irréversible">
              <p className="text-[12px] opacity-75 leading-relaxed">
                Supprime tous les scores enregistrés dans le classement public. Les comptes des joueurs et leurs sauvegardes de partie ne sont pas supprimés.
              </p>
              {resetConfirm ? (
                <div className="rounded-lg border border-red-500/40 bg-red-500/5 p-3 space-y-2">
                  <p className="font-semibold text-[12px]">Confirmer la remise à zéro de tout le classement ?</p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={resetBusy}
                      className="btn-danger rounded-lg px-3 py-2 text-[12px] font-semibold"
                      onClick={async () => {
                        setResetBusy(true);
                        setResetMessage('');
                        try {
                          await leaderboard.adminReset();
                          setResetMessage('Classement réinitialisé avec succès.');
                          setResetConfirm(false);
                        } catch (error) {
                          setResetMessage(error instanceof Error ? error.message : 'Impossible de réinitialiser le classement.');
                        } finally {
                          setResetBusy(false);
                        }
                      }}
                    >
                      {resetBusy ? 'Réinitialisation…' : 'Oui, tout effacer'}
                    </button>
                    <button type="button" disabled={resetBusy} className="btn-ghost rounded-lg px-3 py-2 text-[12px]" onClick={() => setResetConfirm(false)}>
                      Annuler
                    </button>
                  </div>
                </div>
              ) : (
                <button type="button" className="btn-danger w-full rounded-lg py-2.5 text-[13px] font-semibold" onClick={() => { setResetConfirm(true); setResetMessage(''); }}>
                  <span className="inline-flex items-center gap-2"><IconRefresh size={15} /> Réinitialiser le classement</span>
                </button>
              )}
              {resetMessage && <p role="status" className="text-[12px] font-medium">{resetMessage}</p>}
            </AdminBlock>
          )}

          {tab === 'Actions' && (
            <>
              <AdminBlock title="Événements" value="Déclencher immédiatement">
                <div className="flex flex-wrap gap-1.5">
                  {[
                    ['bus', 'Bus'],
                    ['tram', 'Tram'],
                    ['idol', 'Idole'],
                    ['guide', 'Guide'],
                    ['parade', 'Défilé'],
                    ['plane', 'Avion'],
                    ['courier', 'Coursier'],
                    ['robot', 'Robot'],
                    ['fling', 'Éjecter les gens'],
                  ].map(([k, label]) => (
                    <ABtn key={k} onClick={() => game.adminTrigger(k)}>
                      {label}
                    </ABtn>
                  ))}
                </div>
              </AdminBlock>
              <AdminBlock title="Effets spéciaux" value="Ambiance">
                <div className="flex flex-wrap gap-1.5">
                  <ABtn onClick={() => { game.boostDoor(60, 3, 1.5); game.notify(); }}>Boost de porte 60 s</ABtn>
                  <ABtn onClick={() => { for (let i = 0; i < game.portals; i++) game.burst(0, game.portalY(i), 3, 'confetti', 20); game.notify(); }}>Confettis</ABtn>
                  <ABtn onClick={() => { game.flash = 0.8; game.notify(); }}>Flash</ABtn>
                </div>
              </AdminBlock>
              <AdminBlock title="Fin de partie" value="Danger">
                <div className="flex flex-wrap gap-1.5">
                  <ABtn onClick={() => game.adminTrigger('ending')}>Afficher l'écran de fin</ABtn>
                  <ABtn onClick={() => game.adminTrigger('reset')}>Réinitialiser entièrement</ABtn>
                </div>
                <p className="text-[11px] opacity-65 mt-1 flex gap-1.5 items-start">
                  <IconWarning size={14} />
                  La réinitialisation efface la sauvegarde et l'accès admin.
                </p>
              </AdminBlock>
              <AdminBlock title="Réglages rapides" value="Triche active">
                <Toggle label="Achats gratuits" value={a.free} onChange={(v) => set({ free: v })} />
                <Toggle label="Mettre le jeu en pause" value={a.paused} onChange={(v) => set({ paused: v })} />
              </AdminBlock>
            </>
          )}

          {tab === 'Réglages' && (
            <>
              <AdminBlock title="Vitesse du jeu" value={`×${a.speed.toFixed(1).replace('.', ',')}`}>
                <Slider label="Vitesse" value={a.speed} min={0.1} max={5} step={0.1} onChange={(v) => set({ speed: v })} fmt={(v) => `×${v.toFixed(1).replace('.', ',')}`} />
                <div className="flex gap-1.5 mt-1">
                  <ABtn active={a.speed === 1} onClick={() => set({ speed: 1 })}>Normal</ABtn>
                  <ABtn active={a.speed === 2} onClick={() => set({ speed: 2 })}>×2</ABtn>
                  <ABtn active={a.speed === 3} onClick={() => set({ speed: 3 })}>×3</ABtn>
                  <ABtn active={a.speed === 5} onClick={() => set({ speed: 5 })}>×5</ABtn>
                </div>
              </AdminBlock>
              <AdminBlock title="Affichage" value="Ajustements généraux">
                <Toggle label="Achats gratuits" value={a.free} onChange={(v) => set({ free: v })} />
                <Toggle label="Kick admin en pause" value={a.paused} onChange={(v) => set({ paused: v })} />
                <Toggle label="Afficher les réglages de la scène" value={a.showDebug} onChange={(v) => set({ showDebug: v })} />
              </AdminBlock>
              <AdminBlock title="Accès au panneau" value="Le panneau reste accessible via l'onglet ADMIN.">
                <button type="button" className="btn-ghost rounded-lg px-3 py-1.5 text-[12px]" onClick={() => game.setAdminUnlocked(false)}>
                  Masquer l'onglet ADMIN
                </button>
              </AdminBlock>
              <AdminBlock title="Sauvegarde" value="Les triches sont appliquées et sauvegardées automatiquement.">
                <div className="flex flex-wrap gap-1.5">
                  <ABtn onClick={() => { game.save(); game.toast('Sauvegarde effectuée', 'État actuel écrit sur le disque.'); }}>Sauvegarder maintenant</ABtn>
                  <ABtn onClick={() => { game.toast('Sauvegarde effacée', 'La partie actuelle reste en mémoire.'); try { localStorage.removeItem('round-and-round-inc-save-v1'); } catch { /* ignore */ } }}>Effacer la sauvegarde</ABtn>
                </div>
              </AdminBlock>
            </>
          )}
          <div className="text-[10.5px] opacity-50 pb-4">Panneau de développement · les valeurs de triche ne sont pas équilibrées et servent à tester librement le jeu.</div>
        </div>
      </div>
    </div>
  );
}

function AdminBlock({ title, value, children }: { title: string; value: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-[rgba(var(--ink-rgb),0.22)] p-3">
      <div className="flex justify-between items-baseline gap-2">
        <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] opacity-70">{title}</h3>
        <span className="text-[11.5px] font-semibold tabular text-right">{value}</span>
      </div>
      <div className="mt-2 space-y-2">{children}</div>
    </section>
  );
}

function ABtn({ children, onClick, active }: { children: React.ReactNode; onClick: () => void; active?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'rounded-md border px-2.5 py-1 text-[12px] transition active:scale-95 cursor-pointer',
        active ? 'bg-[var(--ink)] text-[var(--paper)] border-[var(--ink)]' : 'border-[rgba(var(--ink-rgb),0.3)] hover:bg-[rgba(var(--ink-rgb),0.08)]',
      )}
    >
      {children}
    </button>
  );
}

function AmountInput({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <input
      type="number"
      min={0}
      value={value}
      onChange={(e) => onChange(Math.max(0, Number(e.target.value) || 0))}
      className="w-full rounded-md border border-[rgba(var(--ink-rgb),0.3)] bg-transparent px-2 py-1.5 tabular text-[13px]"
    />
  );
}

function Slider({ label, value, min, max, step, onChange, fmt }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; fmt: (v: number) => string }) {
  return (
    <label className="flex items-center gap-2">
      <span className="flex-1 text-[12px] opacity-80">{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-[120px]" />
      <span className="w-[52px] text-right tabular text-[12px] font-semibold">{fmt(value)}</span>
    </label>
  );
}

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" onClick={() => onChange(!value)} className="flex w-full items-center justify-between gap-2 rounded-md border border-[rgba(var(--ink-rgb),0.2)] px-2.5 py-1.5 text-left">
      <span className="text-[12.5px]">{label}</span>
      <span className={cn('w-9 h-5 rounded-full border border-[rgba(var(--ink-rgb),0.4)] relative transition', value ? 'bg-[var(--ink)]' : 'bg-transparent')}>
        <span className={cn('absolute top-[2px] w-[14px] h-[14px] rounded-full transition-all', value ? 'left-[20px] bg-[var(--paper)]' : 'left-[3px] bg-[var(--ink)]')} />
      </span>
    </button>
  );
}

export function AdminTabButton({ onClick, inset }: { onClick: () => void; inset: number }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title="Panneau admin"
      style={{ right: inset + 12 }}
      className="absolute right-3 top-16 md:top-[72px] z-[15] inline-flex items-center gap-1.5 rounded-full border border-[rgba(var(--ink-rgb),0.3)] bg-[rgba(var(--paper-rgb),0.92)] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] backdrop-blur hover:bg-[rgba(var(--ink-rgb),0.08)] cursor-pointer"
    >
      <IconGear size={14} />
      Admin
    </button>
  );
}

export function AdminUnlockButton({ game, onOpen }: { game: Game; onOpen: () => void }) {
  if (game.adminUnlocked) {
    return (
      <div className="mt-4 flex flex-wrap gap-2 items-center justify-between">
        <button type="button" className="btn-ghost rounded-lg px-3 py-1.5 text-[13px] inline-flex items-center gap-1.5" onClick={onOpen}>
          <IconRefresh size={15} />
          Ouvrir le panneau admin
        </button>
      </div>
    );
  }
  return (
    <div className="mt-4 rounded-lg border border-[rgba(var(--ink-rgb),0.18)] p-3 flex flex-wrap items-center justify-between gap-2">
      <div>
        <div className="text-[12px] font-semibold">Panneau admin</div>
        <div className="text-[11px] opacity-65">Ajoutez, retirez ou modifiez tout ce que vous voulez.</div>
      </div>
      <button
        type="button"
        className="btn-ghost rounded-lg px-3 py-1.5 text-[12px]"
        onClick={() => {
          game.setAdminUnlocked(true);
          onOpen();
        }}
      >
        Activer le panneau
      </button>
    </div>
  );
}

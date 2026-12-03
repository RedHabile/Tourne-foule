import { useEffect, useState, type ReactNode } from 'react';
import { isNickname, MAX_NICKNAME_LENGTH, normalizeNickname } from '../../shared/leaderboard.mjs';
import type { Game } from '../game/engine';
import { WORDMARK } from '../game/brand';
import { CONTRACTS, CROWD_OPTIONS, LEVEL_ENERGY, PERKS, STAGES, STAGE_MULT, fmtFull, fmtMoney, fmtTime } from '../game/constants';
import { cn } from '../utils/cn';
import { IconCheck, IconClose, IconDoor, IconMouse, IconPlay, IconRefresh, IconRestart, IconRotate, IconTrophy, IconWarning, IconZap } from './icons';
import type { Leaderboard } from '../useLeaderboard';
import type { Account } from '../useAccount';
import { AdminUnlockButton } from './AdminPanel';
import { RunSetup } from './RunSetup';
import { MAX_PORTALS, PORTAL_BUILD_LEVELS, PORTAL_NAMES } from '../game/portals';

type Tab = 'perks' | 'reopen';

type MenuActions = { onOpenAdmin: () => void; onOpenRanking: () => void; account: Account };

export function Overlays({ game, leaderboard, reopenTab, onOpenAdmin, onOpenRanking, account }: MenuActions & { game: Game; leaderboard: Leaderboard; reopenTab: Tab }) {
  const s = game.state;
  return (
    <>
      <Toasts game={game} />
      {!s.started && <StartOverlay game={game} leaderboard={leaderboard} account={account} onOpenAdmin={onOpenAdmin} onOpenRanking={onOpenRanking} />}
      {s.started && game.paused && game.uiDialog === null && <PauseOverlay game={game} account={account} onOpenAdmin={onOpenAdmin} onOpenRanking={onOpenRanking} />}
      {game.uiDialog === 'reopen' && <ReopenDialog game={game} initialTab={reopenTab} />}
      {game.uiDialog === 'levels' && <LevelsDialog game={game} />}
      {game.uiDialog === 'ending' && <EndingDialog game={game} onOpenRanking={onOpenRanking} />}
    </>
  );
}

function Shell({ children, onClose, wide }: { children: ReactNode; onClose?: () => void; wide?: boolean }) {
  return (
    <div className="absolute inset-0 z-20 flex items-start sm:items-center justify-center p-3 md:p-6 bg-[rgba(var(--paper-rgb),0.72)] backdrop-blur-[3px] fade-in overflow-y-auto">
      <div
        className={cn(
          'relative w-full my-auto rounded-2xl border border-[rgba(var(--ink-rgb),0.28)] bg-[var(--paper)] shadow-[0_30px_70px_-30px_rgba(var(--ink-rgb),0.55)] p-5 md:p-8 pop-in',
          wide ? 'max-w-[720px]' : 'max-w-[560px]',
        )}
      >
        {onClose && (
          <button type="button" className="icon-btn absolute top-3 right-3" onClick={onClose} aria-label="Fermer">
            <IconClose size={18} />
          </button>
        )}
        {children}
      </div>
    </div>
  );
}

function Toasts({ game }: { game: Game }) {
  return (
    <div className={cn('absolute left-1/2 -translate-x-1/2 z-[15] flex flex-col gap-2 items-center pointer-events-none w-[min(92vw,420px)]', game.jam ? 'top-[178px]' : 'top-20')}>
      {game.toasts.map((t) => (
        <div
          key={t.id}
          className="toast rounded-lg border border-[rgba(var(--ink-rgb),0.3)] bg-[var(--paper)] px-4 py-2 shadow-[0_10px_30px_-12px_rgba(var(--ink-rgb),0.5)] text-center transition-opacity"
          style={{ opacity: t.t > 4 ? Math.max(0, 1 - (t.t - 4) / 0.6) : 1 }}
        >
          <div className="font-semibold text-[14px] leading-tight">{t.title}</div>
          {t.body && <div className="text-[12px] opacity-75 mt-0.5">{t.body}</div>}
        </div>
      ))}
    </div>
  );
}

function Step({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return (
    <li className="flex gap-3 items-start rounded-lg border border-[rgba(var(--ink-rgb),0.16)] p-3">
      <div className="w-9 h-9 shrink-0 rounded-full bg-[var(--ink)] text-[var(--paper)] flex items-center justify-center">{icon}</div>
      <div>
        <div className="font-semibold text-[14px]">{title}</div>
        <div className="opacity-80 text-[12.5px] leading-snug mt-0.5">{text}</div>
      </div>
    </li>
  );
}

function Seg<T extends string | number | boolean>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex rounded-lg border border-[rgba(var(--ink-rgb),0.25)] p-0.5 text-[12.5px]">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          onClick={() => onChange(o.value)}
          className={cn('px-3 py-1 rounded-md transition cursor-pointer', o.value === value ? 'bg-[var(--ink)] text-[var(--paper)]' : 'hover:bg-[rgba(var(--ink-rgb),0.07)]')}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 flex-wrap">
      <span className="opacity-80">{label}</span>
      {children}
    </div>
  );
}

function SettingsBlock({ game }: { game: Game }) {
  const st = game.settings;
  return (
    <div className="grid gap-3 text-[13px]">
      <Row label="Thème">
        <Seg
          options={[
            { value: 'light', label: 'Clair' },
            { value: 'dark', label: 'Sombre' },
          ]}
          value={st.theme}
          onChange={(v) => game.updateSettings({ theme: v })}
        />
      </Row>
      <Row label="Luminosité du blanc">
        <input type="range" min={0.55} max={1} step={0.05} value={st.brightness} onChange={(e) => game.updateSettings({ brightness: Number(e.target.value) })} className="w-[150px]" />
      </Row>
      <Row label="Foule affichée">
        <div className="flex flex-col items-end gap-1">
          <Seg options={CROWD_OPTIONS.map((c) => ({ value: c, label: c.toLocaleString('fr-FR') }))} value={st.crowdCap} onChange={(v) => game.updateSettings({ crowdCap: v })} />
          <span className="text-[10.5px] opacity-60">Actuellement {game.crowdDisplay.toLocaleString('fr-FR')} personnes (grandit avec le niveau)</span>
        </div>
      </Row>
      <Row label="Son">
        <Seg
          options={[
            { value: false, label: 'Activé' },
            { value: true, label: 'Coupé' },
          ]}
          value={st.muted}
          onChange={(v) => game.updateSettings({ muted: v })}
        />
      </Row>
    </div>
  );
}

function StartOverlay({ game, leaderboard, onOpenAdmin, onOpenRanking, account }: MenuActions & { game: Game; leaderboard: Leaderboard }) {
  const [help, setHelp] = useState(false);
  const [nickname, setNickname] = useState(leaderboard.profile.name);
  const [nameError, setNameError] = useState('');
  const [confirmRestart, setConfirmRestart] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const cleanName = normalizeNickname(nickname);
  const canPlay = isNickname(cleanName);
  const nameSaved = canPlay && cleanName === leaderboard.profile.name;

  useEffect(() => {
    setNickname((value) => normalizeNickname(value) === leaderboard.profile.name ? value : leaderboard.profile.name);
  }, [leaderboard.profile.name]);
  useEffect(() => {
    if (!help) return;
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setHelp(false); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [help]);
  return (
    <>
      <main className="rr-intro absolute inset-0 z-20" inert={help || accountOpen}>
        <div className="rr-intro-copy">
          <p className="rr-intro-label"><IconDoor size={19} /> Place des Halles</p>
          <h1 className="font-serif-d">{WORDMARK[0]}<span className="rr-wordmark-accent">{WORDMARK[1]}</span></h1>
          <p className="rr-intro-description">Fais tourner la porte, fais entrer la foule et agrandis ton magasin.</p>
          <RunSetup game={game} />
          <form onSubmit={(event) => {
            event.preventDefault();
            if (!account.session) {
              setNameError('Connecte-toi ou crée un compte avant de jouer.');
              return;
            }
            if (!canPlay) {
              setNameError('Saisis un pseudo valide pour jouer.');
              return;
            }
            const error = leaderboard.saveName(cleanName);
            setNameError(error ?? '');
            if (!error) game.start();
          }}>
            <div className="rr-player-field">
              <div className="rr-player-label">
                <label htmlFor="rr-welcome-nickname">Ton pseudo</label>
                <span>{nameSaved && leaderboard.profilePersistent ? 'Enregistré sur cet appareil' : 'Obligatoire pour jouer'}</span>
              </div>
              <input
                id="rr-welcome-nickname" type="text" className="rr-nickname-input" required minLength={2} maxLength={MAX_NICKNAME_LENGTH}
                autoComplete="nickname" placeholder="Pseudo pour le classement" value={nickname}
                aria-invalid={!!nameError} aria-describedby="rr-welcome-name-note"
                onChange={(event) => {
                  const value = event.target.value;
                  const normalized = normalizeNickname(value);
                  setNickname(value);
                  setNameError('');
                  if (isNickname(normalized)) leaderboard.saveName(normalized, false);
                }}
                onBlur={() => {
                  if (canPlay) void leaderboard.sync();
                  else if (cleanName) setNameError('Utilise 2 à 20 caractères, en commençant par une lettre ou un chiffre.');
                }}
              />
              <p id="rr-welcome-name-note" className={nameError ? 'rr-player-error' : 'rr-player-hint'}>
                {nameError || (nameSaved
                  ? leaderboard.profilePersistent ? 'Enregistrement automatique, aucun bouton à cliquer.' : 'Ton navigateur bloque la sauvegarde. Pseudo conservé pour cette session.'
                  : 'Entre un pseudo de 2 à 20 caractères pour débloquer Jouer.')}
              </p>
            </div>
            <div className="rr-intro-actions">
              <button type="submit" disabled={!canPlay || !account.session} className="btn-primary rr-start-button inline-flex items-center justify-center gap-2 rounded-md px-5 py-3 font-semibold">
                Jouer <IconPlay size={16} />
              </button>
              <div className="flex items-center gap-2">
                {confirmRestart ? (
                  <>
                    <span className="text-[11px] opacity-75">Recommencer ?</span>
                    <button type="button" className="btn-danger rounded-lg px-3 py-2 text-[12px] font-semibold" onClick={() => { game.returnToMenu(); setConfirmRestart(false); }}>Confirmer</button>
                    <button type="button" className="btn-ghost rounded-lg px-3 py-2 text-[12px]" onClick={() => setConfirmRestart(false)}>Annuler</button>
                  </>
                ) : (
                  <button type="button" className="btn-ghost rounded-lg px-3 py-2 text-[12px] font-semibold inline-flex items-center gap-1.5" onClick={() => setConfirmRestart(true)}>
                    <IconRestart size={14} /> Nouvelle partie
                  </button>
                )}
              </div>
              <div className="rr-intro-links">
                <button type="button" className="rr-rank-text-action" onClick={onOpenRanking}><IconTrophy size={15} /> Classement</button>
                <button type="button" className="rr-text-button" onClick={() => setHelp(true)}>Commandes</button>
              </div>
            </div>
          </form>
        </div>
        <button type="button" className="absolute right-4 top-4 z-30 btn-ghost rounded-lg px-3 py-2 text-[12px] font-semibold" onClick={() => setAccountOpen(true)}>{account.session ? "Mon compte" : "Se connecter"}</button>
        <footer className="rr-intro-footer">
          <span>Hommage web non officiel</span>
          <span className="text-[10px] opacity-60">{!account.session ? 'Pour enregistrer tes scores, tu dois te connecter.' : `Connecté : ${account.session.user.email}`}</span>
          {account.isAdmin && <AdminRecordsReset leaderboard={leaderboard} onOpenAdmin={() => { game.setAdminUnlocked(true); onOpenAdmin(); }} />}
        </footer>
      </main>
      {accountOpen && (
        <Shell onClose={() => setAccountOpen(false)}>
          <h2 className="font-serif-d font-bold text-[24px] mb-3">Mon compte</h2>
          <AccountAccess account={account} />
        </Shell>
      )}
      {help && (
        <Shell onClose={() => setHelp(false)}>
          <h2 className="font-serif-d font-bold text-[24px]">Commandes et réglages</h2>
          <ul className="my-4 grid gap-2">
            <Step icon={<IconMouse size={18} />} title="Tourner à la main" text="Maintenez le clic ou le doigt et tracez des cercles, ou utilisez les flèches gauche et droite. Le portique ne tourne seul qu’après l’achat de l’Entraînement automatique." />
            <Step icon={<IconRotate size={18} />} title="Agrandir" text={`Ouvrez l’onglet Portiques pour élargir les voies et construire jusqu’à ${MAX_PORTALS} entrées. Les touches 1 à 9 achètent les autres améliorations.`} />
            <Step icon={<IconWarning size={18} />} title="Réparer" text="En cas de panne, cliquez sur le portique ou sur Réparer. Sa remise en marche attire une foule de visiteurs." />
          </ul>
          <SettingsBlock game={game} />
        </Shell>
      )}
    </>
  );
}



function AdminRecordsReset({ leaderboard, onOpenAdmin }: { leaderboard: Leaderboard; onOpenAdmin: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex items-center gap-2 flex-wrap">
      <button type="button" className="rr-text-button" onClick={onOpenAdmin}>Panneau admin</button>
      {confirm ? (
        <>
          <button type="button" disabled={busy} className="rr-text-button" onClick={async () => {
            setBusy(true);
            try { await leaderboard.adminReset(); setMessage('Records réinitialisés.'); }
            catch (error) { setMessage(error instanceof Error ? error.message : 'Échec de la réinitialisation.'); }
            finally { setBusy(false); setConfirm(false); }
          }}>{busy ? 'Réinitialisation…' : 'Confirmer la remise à zéro'}</button>
          <button type="button" className="rr-text-button" onClick={() => setConfirm(false)}>Annuler</button>
        </>
      ) : <button type="button" className="rr-text-button" onClick={() => { setConfirm(true); setMessage(''); }}>Réinitialiser les records</button>}
      {message && <span className="text-[10px]">{message}</span>}
    </div>
  );
}

function AccountAccess({ account }: { account: Account }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  return (
    <div className="grid gap-3">
      {account.session ? (
        <>
          <p className="text-[13px]">Connecté avec <strong>{account.session.user.email}</strong>.</p>
          {account.isAdmin && <p className="text-[11px] opacity-70">Compte administrateur</p>}
          <button type="button" className="btn-ghost rounded-lg px-4 py-2 text-[13px]" onClick={account.signOut}>Se déconnecter</button>
        </>
      ) : (
        <>
          <label className="grid gap-1 text-[12px]">Adresse e-mail
            <input type="email" autoComplete="email" className="rr-nickname-input" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nom@exemple.com" />
          </label>
          <label className="grid gap-1 text-[12px]">Mot de passe
            <input type="password" minLength={8} autoComplete="current-password" className="rr-nickname-input" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="8 caractères minimum" />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={account.busy || !email.trim() || password.length < 8} className="btn-primary rounded-md px-3 py-2 text-[12px] font-semibold" onClick={() => void account.signIn(email, password)}>Se connecter</button>
            <button type="button" disabled={account.busy || !email.trim() || password.length < 8} className="btn-ghost rounded-md px-3 py-2 text-[12px]" onClick={() => void account.signUp(email, password)}>S'inscrire</button>
          </div>
          <p className="text-[11px] opacity-70">La connexion est nécessaire uniquement pour enregistrer tes scores.</p>
          {account.message && <p role="status" className="rr-player-hint">{account.message}</p>}
        </>
      )}
    </div>
  );
}

function PauseOverlay({ game, onOpenAdmin, onOpenRanking, account }: MenuActions & { game: Game }) {
  return (
    <Shell onClose={() => game.setPaused(false)}>
      <h2 className="font-serif-d font-bold text-[28px] leading-none">Pause</h2>
      <p className="text-[13px] opacity-75 mt-1">Mode {game.mode.name} · {game.mode.duration}. Le format se choisit au début d’une nouvelle partie.</p>
      <button
        type="button"
        onClick={() => game.setDialog('levels')}
        className="mt-4 w-full rounded-lg border border-[rgba(var(--ink-rgb),0.25)] px-3 py-2 flex items-center justify-between text-left hover:border-[var(--ink)] cursor-pointer"
      >
        <span>
          <span className="block text-[13px] font-semibold">Niveaux et progression</span>
          <span className="block text-[11.5px] opacity-70">Niveau {game.level} · {STAGES[game.stageIdx].name}</span>
        </span>
        <span className="text-[12px] tabular opacity-75">{Math.round(game.levelProgress * 100)} % →</span>
      </button>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" className="btn-ghost px-3 py-2 rounded-lg text-[12px] font-semibold inline-flex items-center gap-2" onClick={() => game.replayTutorial()}>
          <IconRotate size={15} /> Rejouer le tutoriel
        </button>
        <button type="button" className="btn-ghost px-3 py-2 rounded-lg text-[12px] font-semibold inline-flex items-center gap-2" onClick={onOpenRanking}>
          <IconTrophy size={15} /> Classement
        </button>
      </div>
      <div className="mt-4">
        <SettingsBlock game={game} />
      </div>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
        <button type="button" className="btn-ghost rounded-lg px-3 py-2 text-[12px] font-semibold inline-flex items-center gap-1.5" onClick={() => game.returnToMenu()}>
          <IconRestart size={15} /> Retour au menu principal
        </button>
        <button type="button" className="btn-primary px-6 py-2.5 rounded-lg font-semibold inline-flex items-center gap-2" onClick={() => game.setPaused(false)}>
          <IconPlay size={16} /> Reprendre
        </button>
      </div>
      {account.isAdmin && <AdminUnlockButton game={game} onOpen={onOpenAdmin} />}
    </Shell>
  );
}

function TabBtn({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={cn('flex-1 rounded-md py-1.5 text-[13px] font-medium transition cursor-pointer', active ? 'bg-[var(--paper)] shadow-sm' : 'opacity-70 hover:opacity-100')}>
      {children}
    </button>
  );
}

function ReopenDialog({ game, initialTab }: { game: Game; initialTab: Tab }) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [contract, setContract] = useState<string | null>(game.state.contract);
  const energy = game.reopenEnergy;
  const spin = game.state.spin;
  return (
    <Shell wide onClose={() => game.setDialog(null)}>
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 shrink-0 rounded-full bg-[var(--ink)] text-[var(--paper)] flex items-center justify-center">
          <IconRefresh size={20} />
        </div>
        <div>
          <h2 className="font-serif-d font-bold text-[24px] md:text-[26px] leading-none">Réouvrir l'entreprise</h2>
          <p className="text-[13px] opacity-75 mt-1">Fermez la boutique, rouvrez-la plus forte.</p>
        </div>
        <div className="ml-auto flex items-center gap-1.5 text-[16px] font-bold tabular shrink-0">
          <IconZap size={18} />
          {spin}
        </div>
      </div>
      <div className="mt-5 flex gap-1 p-1 rounded-lg bg-[rgba(var(--ink-rgb),0.07)]">
        <TabBtn active={tab === 'perks'} onClick={() => setTab('perks')}>
          Avantages permanents
        </TabBtn>
        <TabBtn active={tab === 'reopen'} onClick={() => setTab('reopen')}>
          Réouverture & contrat
        </TabBtn>
      </div>
      {tab === 'perks' ? (
        <div className="mt-4 grid sm:grid-cols-2 gap-2 max-h-[46vh] overflow-y-auto pr-1">
          {PERKS.map((p) => {
            const lvl = game.perk(p.id);
            const maxed = lvl >= p.max;
            const cost = game.perkCost(p);
            const ok = !maxed && spin >= cost;
            return (
              <div key={p.id} className="rounded-lg border border-[rgba(var(--ink-rgb),0.18)] p-3 flex flex-col gap-1">
                <div className="flex justify-between items-baseline gap-2">
                  <span className="font-semibold text-[14px]">{p.name}</span>
                  <span className="text-[11px] opacity-70 tabular whitespace-nowrap">
                    Rang {lvl}/{p.max}
                  </span>
                </div>
                <p className="text-[12px] opacity-80 leading-snug">{p.desc}</p>
                <button
                  type="button"
                  disabled={!ok}
                  onClick={() => game.buyPerk(p.id)}
                  className={cn(
                    'mt-1 self-start rounded-full border px-3 py-1 text-[12px] font-semibold inline-flex items-center gap-1 transition',
                    ok ? 'bg-[var(--ink)] text-[var(--paper)] border-[var(--ink)] hover:opacity-90 active:scale-95 cursor-pointer' : 'opacity-45 cursor-not-allowed',
                  )}
                >
                  {maxed ? (
                    <>
                      <IconCheck size={12} /> Acquis
                    </>
                  ) : (
                    <>
                      <IconZap size={12} /> {cost}
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          <div className="rounded-lg border border-[rgba(var(--ink-rgb),0.18)] p-3 text-[13px] leading-relaxed">
            {game.canReopen ? (
              <>
                Pour cette série <b>{fmtFull(game.state.runAdmitted)}</b> entrées : la réouverture rapporte <b>{energy}</b> énergie de rotation.
              </>
            ) : (
              <>
                Il faut au moins <b>{fmtFull(game.reopenMinimum)}</b> entrées dans cette série pour réouvrir (actuellement {fmtFull(game.state.runAdmitted)}). Restez plus longtemps pour gagner davantage d'énergie.
              </>
            )}{' '}
            L'argent, les niveaux et la porte repartent de zéro ; le compteur cumulé, les avantages et le titre de l'entreprise sont conservés.
          </div>
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.12em] opacity-70 mb-2">Contrat pour la prochaine série</div>
            <div className="grid sm:grid-cols-2 gap-2">
              <ContractOpt selected={contract === null} onClick={() => setContract(null)} name="Aucun contrat" desc="Sans modificateur." />
              {CONTRACTS.map((c) => (
                <ContractOpt key={c.id} selected={contract === c.id} onClick={() => setContract(c.id)} name={c.name} desc={c.desc} />
              ))}
            </div>
          </div>
        </div>
      )}
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <button type="button" className="btn-ghost rounded-lg px-4 py-2 text-[14px]" onClick={() => game.setDialog(null)}>
          Fermer
        </button>
        {tab === 'reopen' && (
          <button
            type="button"
            disabled={!game.canReopen}
            className="btn-primary rounded-lg px-5 py-2 text-[14px] font-semibold inline-flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
            onClick={() => game.reopen(contract)}
          >
            <IconRefresh size={16} />
            Réouvrir · +{energy} énergie
          </button>
        )}
      </div>
    </Shell>
  );
}

function ContractOpt({ selected, onClick, name, desc }: { selected: boolean; onClick: () => void; name: string; desc: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'text-left rounded-lg border p-3 transition cursor-pointer',
        selected ? 'border-[var(--ink)] bg-[rgba(var(--ink-rgb),0.06)] shadow-[inset_0_0_0_1px_var(--ink)]' : 'border-[rgba(var(--ink-rgb),0.18)] hover:border-[rgba(var(--ink-rgb),0.5)]',
      )}
    >
      <div className="flex items-center gap-2">
        <span className={cn('w-3.5 h-3.5 rounded-full border-2 border-[var(--ink)] inline-flex items-center justify-center')}>{selected && <span className="w-2 h-2 rounded-full bg-[var(--ink)]" />}</span>
        <span className="font-semibold text-[13px]">{name}</span>
      </div>
      <div className="text-[11.5px] opacity-75 mt-1 leading-snug">{desc}</div>
    </button>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-[rgba(var(--ink-rgb),0.18)] p-3">
      <div className="text-[11px] uppercase tracking-[0.1em] opacity-65">{label}</div>
      <div className="font-bold text-[18px] tabular mt-0.5 leading-tight">{value}</div>
    </div>
  );
}


function LevelsDialog({ game }: { game: Game }) {
  return (
    <Shell wide onClose={() => game.setDialog(null)}>
      <div className="flex items-start gap-3">
        <div className="w-11 h-11 shrink-0 rounded-md bg-[var(--ink)] text-[var(--paper)] flex flex-col items-center justify-center leading-none">
          <span className="text-[8px] tracking-[0.12em] opacity-80">NIV.</span>
          <span className="font-bold text-[17px] tabular">{game.level}</span>
        </div>
        <div className="flex-1">
          <h2 className="font-serif-d font-bold text-[24px] md:text-[27px] leading-none">Niveaux & progression</h2>
          <p className="text-[13px] opacity-75 mt-1">
            Mode {game.mode.name} · {STAGES.length} niveaux. Les paliers et le prix des améliorations dépendent du format de partie.
          </p>
        </div>
      </div>
      <div className="mt-4 rounded-lg border border-[rgba(var(--ink-rgb),0.22)] p-3 bg-[rgba(var(--ink-rgb),0.04)]">
        <div className="flex flex-wrap justify-between items-baseline gap-2">
          <div className="font-semibold text-[15px]">{STAGES[game.stageIdx].name}</div>
          <div className="text-[12px] tabular opacity-75">
            {fmtFull(game.state.humanityIn)} entrées
            {game.nextStage ? ` · ${fmtFull(game.levelEntriesLeft)} avant le niveau ${game.level + 1}` : ' · niveau maximum'}
          </div>
        </div>
        <div className="h-[5px] rounded bg-[rgba(var(--ink-rgb),0.15)] mt-2 overflow-hidden">
          <div className="h-full bg-[var(--ink)] transition-[width] duration-300" style={{ width: `${(game.levelProgress * 100).toFixed(1)}%` }} />
        </div>
        <div className="mt-1 flex justify-between text-[11px] opacity-70 tabular">
          <span>{fmtFull(game.stageThreshold(game.stageIdx))}</span>
          {game.nextStage && <span>{fmtFull(game.nextStage.min)}</span>}
        </div>
      </div>
      <ol className="mt-4 max-h-[46vh] overflow-y-auto pr-1 space-y-1.5">
        {STAGES.map((st, i) => {
          const done = i < game.stageIdx;
          const current = i === game.stageIdx;
          const entrances = PORTAL_NAMES.filter((_, index) => index > 0 && game.requiredShopLevel(PORTAL_BUILD_LEVELS[index]) === i + 1);
          return (
            <li
              key={st.name}
              className={cn(
                'flex items-center gap-3 rounded-lg border px-3 py-2',
                current ? 'border-[var(--ink)] bg-[rgba(var(--ink-rgb),0.06)] shadow-[inset_0_0_0_1px_var(--ink)]' : done ? 'border-[rgba(var(--ink-rgb),0.18)]' : 'border-[rgba(var(--ink-rgb),0.13)] opacity-75',
              )}
            >
              <span className={cn('w-7 h-7 shrink-0 rounded-full flex items-center justify-center text-[12px] font-bold tabular border', done || current ? 'bg-[var(--ink)] text-[var(--paper)] border-[var(--ink)]' : 'border-[rgba(var(--ink-rgb),0.3)]')}>
                {done ? <IconCheck size={14} /> : i + 1}
              </span>
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                  <span className="font-semibold text-[13px]">{st.name}</span>
                  <span className="text-[11.5px] tabular opacity-75">
                    {i === 0 ? 'Départ' : `dès ${fmtFull(game.stageThreshold(i))} entrées`}
                  </span>
                </div>
                <div className="text-[11px] opacity-65 leading-snug">
                  Flux & prix ×{STAGE_MULT.toFixed(2).replace('.', ',')} · +{LEVEL_ENERGY} énergie · boutique plus grande
                  {current && <span className="opacity-90"> · niveau actuel</span>}
                </div>
                {i === 0 && <p className="mt-0.5 text-[11px] font-semibold">Portique Atlas ouvert au départ</p>}
                {entrances.length > 0 && <p className="mt-0.5 text-[11px] font-semibold">À construire : {entrances.join(', ')}</p>}
              </div>
            </li>
          );
        })}
      </ol>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11.5px] opacity-70 max-w-[420px]">
          Objectif final : faire entrer les 8,2 milliards de personnes. La barre du haut montre votre avancée vers l'humanité entière.
        </p>
        <button type="button" className="btn-primary rounded-lg px-5 py-2 text-[14px] font-semibold" onClick={() => game.setDialog(null)}>
          Continuer à tourner
        </button>
      </div>
    </Shell>
  );
}

function EndingDialog({ game, onOpenRanking }: { game: Game; onOpenRanking: () => void }) {
  const st = game.state.stats;
  const [confirm, setConfirm] = useState(false);
  const timeline = st.stageTimes.map((t, i) => ({ name: STAGES[i]?.name ?? '', t }));
  return (
    <Shell wide>
      <div className="text-center">
        <div className="font-serif-d font-bold text-[12px] tracking-[0.3em] uppercase opacity-70">Fin · {game.mode.name}</div>
        <h2 className="font-serif-d font-bold text-[30px] md:text-[40px] leading-none mt-2">Toute l'humanité est entrée.</h2>
        <p className="mt-3 text-[14px] md:text-[15px] opacity-85">8 200 000 000 de personnes ont franchi la porte tournante. Voici le récit du parcours.</p>
      </div>
      <div className="mt-6 grid grid-cols-2 md:grid-cols-3 gap-2">
        <Stat label="Temps de jeu" value={fmtTime(st.playTime)} />
        <Stat label="Réouvertures" value={fmtFull(st.runs)} />
        <Stat label="Personnes éjectées" value={fmtFull(st.flung)} />
        <Stat label="Combo max" value={`×${st.maxCombo}`} />
        <Stat label="Revenus totaux" value={fmtMoney(st.earned)} />
        <Stat label="Améliorations achetées" value={fmtFull(st.purchases)} />
        <Stat label="Bus et trams" value={fmtFull(st.buses)} />
        <Stat label="Idoles reçues" value={fmtFull(st.idols)} />
        <Stat label="Livraisons" value={fmtFull(st.deliveries)} />
        <Stat label="Réparations" value={fmtFull(st.repairs)} />
        <Stat label="Parachutages" value={fmtFull(st.parachutes)} />
        <Stat label="Énergie de rotation" value={fmtFull(game.state.spin)} />
      </div>
      <div className="mt-5">
        <div className="text-[11px] font-semibold uppercase tracking-[0.12em] opacity-70 mb-2">Chronologie</div>
        <ol className="relative border-l border-[rgba(var(--ink-rgb),0.3)] ml-2 pl-5 space-y-2 text-[13px]">
          {timeline.map((e, i) => (
            <li key={i} className="relative">
              <span className="absolute -left-[26px] top-1.5 w-2.5 h-2.5 rounded-full bg-[var(--ink)]" />
              <span className="font-semibold">{e.name}</span> <span className="opacity-70 tabular">· {fmtTime(e.t)}</span>
            </li>
          ))}
          <li className="relative">
            <span className="absolute -left-[26px] top-1.5 w-2.5 h-2.5 rounded-full border-2 border-[var(--ink)] bg-[var(--paper)]" />
            <span className="font-semibold">Toute l'humanité</span> <span className="opacity-70 tabular">· {fmtTime(st.playTime)}</span>
          </li>
        </ol>
      </div>
      <div className="mt-6 flex flex-wrap justify-between gap-2 items-center">
        <div>
          {confirm ? (
            <span className="inline-flex items-center gap-2 text-[13px]">
              Tout effacer et recommencer ?
              <button type="button" className="btn-danger rounded-lg px-3 py-1.5" onClick={() => game.hardReset()}>
                Oui
              </button>
              <button type="button" className="btn-ghost rounded-lg px-3 py-1.5" onClick={() => setConfirm(false)}>
                Non
              </button>
            </span>
          ) : (
            <button type="button" className="btn-ghost rounded-lg px-3 py-1.5 inline-flex items-center gap-1.5 text-[13px]" onClick={() => setConfirm(true)}>
              <IconRestart size={15} />
              Recommencer une entreprise
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-ghost px-4 py-2.5 rounded-lg font-semibold inline-flex items-center gap-2" onClick={onOpenRanking}>
            <IconTrophy size={16} /> Voir le classement
          </button>
          <button type="button" className="btn-primary px-6 py-2.5 rounded-lg font-semibold" onClick={() => game.dismissEnding()}>
            Continuer à faire tourner
          </button>
        </div>
      </div>
    </Shell>
  );
}

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { MAX_NICKNAME_LENGTH } from '../../shared/leaderboard.mjs';
import { fmtFull } from '../game/constants';
import type { RunMode } from '../game/runModes';
import { readLeaderboard, type Leaderboard, type RankingBoard, type RankedPlayer, type TimedPlayer } from '../useLeaderboard';
import { IconClose, IconRefresh } from './icons';

const MODES: RunMode[] = ['express', 'classic', 'marathon'];
const modeLabel = (mode: RunMode, en: boolean) => ({ express: en ? 'Express' : 'Express', classic: en ? 'Classic' : 'Classique', marathon: 'Marathon' })[mode];
function formatRecordScore(value: string | number): string {
  let score: bigint;
  try { score = BigInt(value); } catch { return '0'; }
  if (score >= 1_000_000_000n) {
    const whole = score / 1_000_000_000n;
    const hundredths = (score % 1_000_000_000n) * 100n / 1_000_000_000n;
    const fraction = hundredths === 0n ? '' : `,${hundredths.toString().padStart(2, '0').replace(/0+$/, '')}`;
    return `${whole.toLocaleString('fr-FR')}${fraction} Md`;
  }
  return score.toLocaleString('fr-FR');
}

function formatTime(ms: number, en: boolean) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (hours) return en ? `${hours}h ${minutes}m ${seconds}s` : `${hours} h ${minutes} min ${seconds} s`;
  if (minutes) return en ? `${minutes}m ${seconds}s` : `${minutes} min ${seconds} s`;
  return en ? `${seconds}s` : `${seconds} s`;
}

export function LeaderboardDialog({ leaderboard, accessToken, onClose }: { leaderboard: Leaderboard; accessToken: string | null; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { profile, status, revision, saveName, liveTime } = leaderboard;
  const [board, setBoard] = useState<RankingBoard | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [name, setName] = useState(profile.name);
  const [error, setError] = useState('');
  const [mode, setMode] = useState<RunMode>('classic');
  const [kind, setKind] = useState<'scores' | 'times'>('scores');
  const [language, setLanguage] = useState<'fr' | 'en'>(() => navigator.language.toLowerCase().startsWith('en') ? 'en' : 'fr');
  const en = language === 'en';
  const t = (fr: string, english: string) => en ? english : fr;

  useEffect(() => {
    const modal = dialog.current;
    modal?.showModal();
    return () => modal?.close();
  }, []);

  useEffect(() => {
    let active = true;
    let fetching = false;
    async function load() {
      if (fetching) return;
      fetching = true;
      try {
        const next = await readLeaderboard(accessToken);
        if (active) { setBoard(next); setUnavailable(false); }
      } catch { if (active) setUnavailable(true); }
      finally { fetching = false; }
    }
    void load();
    const interval = window.setInterval(load, 5000);
    return () => { active = false; window.clearInterval(interval); };
  }, [accessToken, refresh, revision]);

  useEffect(() => { setName(profile.name); }, [profile.name]);
  function onSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) { setError(t('Entre un pseudo avant de l’enregistrer.', 'Enter a nickname before saving.')); return; }
    if (!accessToken) { setError(t('Connecte-toi pour enregistrer ton classement.', 'Sign in to save your leaderboard records.')); return; }
    const message = saveName(name);
    setError(message ?? '');
    if (!message) setName(name.trim());
  }

  const section = board?.[kind][mode];
  const own = section?.own;
  const entries = (section?.entries ?? []) as (RankedPlayer | TimedPlayer)[];
  const isTime = kind === 'times';

  return (
    <dialog ref={dialog} aria-labelledby="rr-ranking-title" className="rr-rank-dialog rr-rank-dialog-v2"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="rr-rank-body">
        <header className="rr-rank-header rr-rank-header-v2">
          <div className="min-w-0">
            <p className="rr-rank-kicker">TOURNIFOULE <span> / {t('TABLEAU DES RECORDS', 'RECORDS BOARD')}</span></p>
            <h2 id="rr-ranking-title" className="font-serif-d">{t('Classement', 'Leaderboard')}</h2>
            <p>{t('Les meilleurs joueurs de chaque mode.', 'The top players in every game mode.')}</p>
          </div>
          <div className="rr-rank-header-actions">
            <div className="rr-rank-language" aria-label="Language">
              <button type="button" aria-pressed={!en} className={!en ? 'active' : ''} onClick={() => setLanguage('fr')}>FR</button>
              <button type="button" aria-pressed={en} className={en ? 'active' : ''} onClick={() => setLanguage('en')}>EN</button>
            </div>
            <button autoFocus type="button" className="icon-btn shrink-0" aria-label={t('Fermer le classement', 'Close leaderboard')} onClick={onClose}><IconClose size={17} /></button>
          </div>
        </header>

        <section aria-label={t('Classements en ligne', 'Online leaderboards')} className="rr-rank-results rr-rank-results-v2">
          <div className="rr-rank-toolbar rr-rank-toolbar-v2">
            <span aria-live="polite">
              {!accessToken ? t('Connexion requise', 'Sign-in required') : unavailable ? t('Serveur indisponible', 'Server unavailable') : board
                ? `${fmtFull(section?.total ?? 0)} ${t('joueurs classés', 'ranked players')}` : t('Chargement…', 'Loading…')}
            </span>
            <button type="button" className="rr-rank-text-action" onClick={() => { void leaderboard.sync(); setRefresh((value) => value + 1); }}><IconRefresh size={14} /> {t('Actualiser', 'Refresh')}</button>
          </div>

          <div className="rr-rank-mode-tabs" role="group" aria-label={t('Mode de jeu', 'Game mode')}>
            {MODES.map((item) => <button key={item} type="button" className={mode === item ? 'active' : ''} aria-pressed={mode === item} onClick={() => setMode(item)}>
              <span>{modeLabel(item, en)}</span><small>{item === 'express' ? t('Rapide', 'Quick') : item === 'classic' ? t('Équilibré', 'Balanced') : t('Longue partie', 'Long run')}</small>
            </button>)}
          </div>

          <div className="rr-rank-kind-tabs" role="tablist" aria-label={t('Type de classement', 'Leaderboard type')}>
            <button type="button" role="tab" aria-selected={!isTime} className={!isTime ? 'active' : ''} onClick={() => setKind('scores')}>
              <span>🏆</span>{t('Meilleurs scores', 'Highest scores')}
            </button>
            <button type="button" role="tab" aria-selected={isTime} className={isTime ? 'active' : ''} onClick={() => setKind('times')}>
              <span>⏱</span>{t('Temps de la partie record', 'Record run time')}
            </button>
          </div>

          {isTime && liveTime?.mode === mode && <p className="rr-rank-local rr-rank-local-v2"><span>{t('Temps de ta partie record en cours', 'Your current record run')}</span><strong className="tabular">{formatTime(liveTime.timeMs, en)} · {t('en direct', 'live')}</strong></p>}
          {unavailable ? (
            <div className="rr-rank-empty rr-rank-empty-v2"><strong>{t('Connexion au classement impossible.', 'Could not connect to the leaderboard.')}</strong><p>{t('Actualise pour réessayer.', 'Refresh to try again.')}</p></div>
          ) : !section || entries.length === 0 ? (
            <div className="rr-rank-empty rr-rank-empty-v2"><strong>{isTime && liveTime?.mode === mode ? t('Ta partie record est en cours.', 'Your record run is in progress.') : t('Aucun record pour ce classement.', 'No records for this board yet.')}</strong><p>{isTime ? t('Le temps affiché en direct sera enregistré dans le classement à la fin de cette partie.', 'The live time shown will be saved to the leaderboard when this run ends.') : t('Joue une partie sans utiliser le panneau admin pour apparaître ici.', 'Play a run without admin tools to appear here.')}</p></div>
          ) : (
            <div className="rr-rank-table-scroll rr-rank-table-scroll-v2" tabIndex={0}>
              <table className="rr-rank-table rr-rank-table-v2">
                <thead><tr><th scope="col">#</th><th scope="col">{t('Joueur', 'Player')}</th><th scope="col">{isTime ? t('Temps', 'Time') : t('Score', 'Score')}</th></tr></thead>
                <tbody>
                  {entries.map((player, index) => (
                    <tr key={player.id} className={[`rr-rank-row-in ${player.rank <= 3 ? `rr-rank-row-rank-${player.rank}` : 'rr-rank-row-standard'}`, player.id === own?.id ? 'is-self' : ''].filter(Boolean).join(' ')} style={{ animationDelay: `${Math.min(index, 24) * 24}ms` }}>
                      <td><span className="rr-rank-index">{String(player.rank).padStart(2, '0')}</span></td>
                      <th scope="row"><strong>{player.name}</strong><small>{player.id === own?.id ? t('Toi', 'You') : modeLabel(player.mode, en)}</small></th>
                      <td className="tabular">{isTime ? formatTime((player as TimedPlayer).timeMs, en) : formatRecordScore((player as RankedPlayer).score)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {own && <p className="rr-rank-local rr-rank-local-v2"><span>{t('Ton rang', 'Your rank')} <strong>#{own.rank}</strong></span><span>{t('Record du mode', 'Mode record')} <strong>{isTime ? formatTime((own as TimedPlayer).timeMs, en) : formatRecordScore((own as RankedPlayer).score)}</strong></span></p>}
        </section>

        <form className="rr-rank-profile rr-rank-profile-v2" onSubmit={onSave}>
          <label htmlFor="rr-ranking-pseudo">{t('Ton pseudo public', 'Your public nickname')}</label>
          <div className="rr-rank-profile-row">
            <input id="rr-ranking-pseudo" className="rr-nickname-input" type="text" maxLength={MAX_NICKNAME_LENGTH} autoComplete="nickname"
              value={name} onChange={(event) => { setName(event.target.value); setError(''); }} placeholder={t('Choisis ton pseudo', 'Choose a nickname')} aria-describedby="rr-ranking-profile-note" />
            <button type="submit" className="btn-primary rounded-md px-3 py-2 text-[12px] font-semibold">{t('Enregistrer', 'Save')}</button>
          </div>
          {error && <p role="alert" className="rr-player-error">{error}</p>}
          <div className="rr-rank-profile-meta"><p id="rr-ranking-profile-note">
            {!accessToken ? t('Connecte-toi pour publier tes records.', 'Sign in to publish your records.') : status === 'failed' ? t('Synchronisation en attente. Réessaie dans un instant.', 'Sync pending. Please try again shortly.') : status === 'sending' ? t('Synchronisation des records…', 'Syncing records…') : t('Un compte = une entrée par mode. Seuls les runs terminés sans admin comptent pour les temps.', 'One account = one entry per mode. Only completed runs without admin count for times.')}
          </p>
          {profile.name && accessToken && <button type="button" className="rr-text-button" onClick={() => { saveName(''); setName(''); setError(''); }}>{t('Retirer mes records', 'Delete my records')}</button>}</div>
        </form>
      </div>
    </dialog>
  );
}

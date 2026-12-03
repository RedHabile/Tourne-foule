import { useEffect, useRef, useState, type FormEvent } from 'react';
import { MAX_NICKNAME_LENGTH } from '../../shared/leaderboard.mjs';
import { fmtFull } from '../game/constants';
import type { Game } from '../game/engine';
import { getRunMode } from '../game/runModes';
import { readLeaderboard, type Leaderboard, type RankingBoard } from '../useLeaderboard';
import { IconClose, IconRefresh } from './icons';

export function LeaderboardDialog({ game, leaderboard, onClose }: { game: Game; leaderboard: Leaderboard; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { profile, status, revision, saveName } = leaderboard;
  const [board, setBoard] = useState<RankingBoard | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [name, setName] = useState(profile.name);
  const [error, setError] = useState('');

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
        const next = await readLeaderboard(profile.token);
        if (active) {
          setBoard(next);
          setUnavailable(false);
        }
      } catch {
        if (active) setUnavailable(true);
      } finally {
        fetching = false;
      }
    }
    void load();
    const interval = window.setInterval(load, 5000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [profile.token, refresh, revision]);

  function onSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) {
      setError('Entre un pseudo avant de l\u2019enregistrer.');
      return;
    }
    const message = saveName(name);
    setError(message ?? '');
    if (!message) setName(name.trim());
  }

  const own = board?.own;
  const local = Math.max(game.rankedScore, profile.score, own?.score ?? 0);
  const durationMultiplier = 1 + Math.min(1, Math.max(0, game.state.stats.playTime) / 7200);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="rr-ranking-title"
      className="rr-rank-dialog"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className="rr-rank-body">
        <header className="rr-rank-header">
          <div>
            <p className="rr-rank-kicker">TourniFoule / Registre des entr&eacute;es</p>
            <h2 id="rr-ranking-title" className="font-serif-d">Classement des joueurs</h2>
            <p>Le score combine les admissions et le temps de jeu. Ton multiplicateur actuel : <strong>×{durationMultiplier.toFixed(2).replace('.', ',')}</strong> (maximum ×2 après 2 h).</p>
          </div>
          <button autoFocus type="button" className="icon-btn shrink-0" aria-label="Fermer le classement" onClick={onClose}>
            <IconClose size={17} />
          </button>
        </header>

        <section aria-label="Scores en ligne" className="rr-rank-results">
          <div className="rr-rank-toolbar">
            <span aria-live="polite">
              {unavailable ? 'Serveur indisponible' : board
                ? `${fmtFull(board.total)} joueur${board.total > 1 ? 's class\u00e9s' : ' class\u00e9'}` : 'Chargement du classement\u2026'}
            </span>
            <button type="button" className="rr-rank-text-action" onClick={() => { void leaderboard.sync(); setRefresh((value) => value + 1); }}>
              <IconRefresh size={14} /> Actualiser
            </button>
          </div>

          {board && board.entries.length > 0 ? (
            <div className="rr-rank-table-scroll" tabIndex={0}>
              <table className="rr-rank-table">
                <thead><tr><th scope="col">Rang</th><th scope="col">Joueur</th><th scope="col">Points de classement</th></tr></thead>
                <tbody>
                  {board.entries.map((player) => (
                    <tr key={player.id} className={player.id === own?.id ? 'is-self' : undefined}>
                      <td><span className="rr-rank-index">{player.rank.toString().padStart(2, '0')}</span></td>
                      <th scope="row">
                        <strong>{player.name}</strong>
                        <small>{getRunMode(player.mode).name}{player.id === own?.id ? ' \u00b7 Toi' : ''}</small>
                      </th>
                      <td className="tabular">{fmtFull(player.score)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="rr-rank-empty" role="status">
              <strong>{unavailable ? 'Connexion au classement impossible.' : board ? 'Aucun joueur class\u00e9 pour le moment.' : 'Recherche des scores en ligne.'}</strong>
              <p>{unavailable ? 'Ton record reste sur cet appareil. Actualise pour r\u00e9essayer.' : board ? 'Enregistre ton pseudo et joue pour apparaître dans le classement.' : 'Les scores viennent du serveur partag\u00e9.'}</p>
            </div>
          )}
          <p className="rr-rank-local tabular">
            <span>Ton score pondéré : <strong>{fmtFull(local)}</strong></span>
            {own && <span>Ton rang : <strong>#{fmtFull(own.rank)}</strong></span>}
          </p>
        </section>

        <form className="rr-rank-profile" onSubmit={onSave}>
          <label htmlFor="rr-ranking-pseudo">Ton pseudo sur cet appareil</label>
          <div className="rr-rank-profile-row">
            <input
              id="rr-ranking-pseudo" className="rr-nickname-input" type="text" maxLength={MAX_NICKNAME_LENGTH} autoComplete="nickname"
              value={name} onChange={(event) => { setName(event.target.value); setError(''); }} placeholder="Ton pseudo"
              aria-describedby="rr-ranking-profile-note"
            />
            <button type="submit" className="btn-primary rounded-md px-3 py-2 text-[12px] font-semibold">Enregistrer</button>
          </div>
          {error && <p role="alert" className="rr-player-error">{error}</p>}
          <div className="rr-rank-profile-meta">
            <p id="rr-ranking-profile-note">
              {game.state.rankingExcluded === 'legacy' ? 'Pour classer une ancienne sauvegarde, lance une nouvelle partie.'
                : game.state.rankingExcluded === 'admin' ? 'Cette partie avec admin n\u2019est pas class\u00e9e.'
                  : status === 'failed' ? 'Envoi en attente. Ton record est conserv\u00e9 sur cet appareil.'
                    : status === 'sending' ? 'Synchronisation du record\u2026'
                      : 'Seuls les scores des parties sans admin sont publi\u00e9s.'}
            </p>
            {profile.name && <button type="button" className="rr-text-button" onClick={() => { saveName(''); setName(''); setError(''); }}>Retirer mon score</button>}
          </div>
        </form>
      </div>
    </dialog>
  );
}
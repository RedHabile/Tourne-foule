import { useEffect, useRef } from 'react';
import { fmtMoney } from '../game/constants';
import type { Game } from '../game/engine';
import { IconCheck, IconRotate, IconTicket } from './icons';

const LESSONS = {
  turn: { number: 1, title: 'Fais tourner le portique', description: 'Trace un cercle à la souris ou au doigt autour de la porte. Au clavier, maintiens une flèche gauche ou droite.' },
  admit: { number: 2, title: 'Accueille ton premier client', description: 'Continue à tourner. Quand un client traverse la porte, il paie son entrée puis ressort sur le côté du magasin.' },
  upgrade: { number: 3, title: 'Achète une amélioration', description: 'Fais entrer quelques clients de plus, puis augmente le prix du billet pour gagner plus à chaque entrée.' },
  done: { number: 3, title: 'La boutique est lancée', description: 'Élargis tes voies dans Portiques. Pour que la porte tourne seule, achète ensuite l’Entraînement automatique.' },
};

export function TutorialPanel({ game }: { game: Game }) {
  const step = game.state.tutorialStep;
  if (!step) return null;
  const lesson = LESSONS[step];
  const cost = game.upgradeCost('fees');
  const ticketMax = !Number.isFinite(cost);
  const canBuy = game.canBuyUpgrade('fees');
  return (
    <section aria-label="Tutoriel guidé" className="rr-tutorial">
      <div className="rr-tutorial-header">
        <span>Tutoriel · {lesson.number}/3</span>
        {step !== 'done' && <button type="button" className="rr-text-button" onClick={() => game.finishTutorial()}>Passer</button>}
      </div>
      <div className="rr-tutorial-track" aria-hidden="true">
        {[1, 2, 3].map((n) => <span key={n} className={n <= lesson.number ? 'is-active' : undefined} />)}
      </div>
      <div role="status" key={step} className="rr-tutorial-lesson">
        <h2 className="font-serif-d">{lesson.title}</h2>
        <p>{step === 'upgrade' && ticketMax ? 'Les droits d’entrée sont au maximum. Achète une autre amélioration ou termine le tutoriel.' : lesson.description}</p>
      </div>
      {(step === 'turn' || step === 'admit' || (step === 'upgrade' && !ticketMax && !canBuy)) && <HoldTurn game={game} />}
      {step === 'upgrade' && !ticketMax && (
        <div className="rr-tutorial-action">
          <button type="button" className="rr-station-action gap-1.5" disabled={!canBuy} onClick={() => game.buy('fees')}>
            <IconTicket size={15} /> {game.u.fees === 0 ? 'Améliorer les droits d’entrée' : 'Augmenter le tarif'}
          </button>
          <span className="tabular" title="Votre argent et le prix de l’amélioration">{fmtMoney(game.state.money)} / {fmtMoney(game.admin.free ? 0 : cost)}</span>
        </div>
      )}
      {step === 'done' && (
        <button type="button" className="rr-station-action rr-tutorial-button gap-2" onClick={() => game.finishTutorial()}>
          <IconCheck size={15} /> Continuer la partie
        </button>
      )}
    </section>
  );
}

function HoldTurn({ game }: { game: Game }) {
  const holding = useRef(false);
  const press = () => {
    if (!game.active || holding.current) return;
    holding.current = true;
    game.audio.unlock();
    game.keyDown('ArrowRight');
  };
  const release = () => {
    if (!holding.current) return;
    holding.current = false;
    game.keyUp('ArrowRight');
  };
  useEffect(() => () => {
    if (holding.current) game.keyUp('ArrowRight');
  }, [game]);
  return (
    <button
      type="button"
      className="rr-station-action rr-tutorial-button gap-2 touch-none select-none"
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        press();
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onBlur={release}
      onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); press(); } }}
      onKeyUp={(e) => { if (e.key === ' ' || e.key === 'Enter') release(); }}
    >
      <IconRotate size={15} /> Maintenir pour tourner
    </button>
  );
}
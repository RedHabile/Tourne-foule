import type { Game } from '../game/engine';
import { RUN_MODES } from '../game/runModes';

export function RunSetup({ game }: { game: Game }) {
  return (
    <fieldset className="rr-run-setup" aria-describedby="run-format-note">
      <legend>Format de partie</legend>
      <div className="rr-mode-picker">
        {RUN_MODES.map((mode) => (
          <label key={mode.id} className="rr-mode-choice">
            <input type="radio" name="run-mode" value={mode.id} checked={game.mode.id === mode.id} onChange={() => game.chooseMode(mode.id)} />
            <span className="rr-mode-face">
              <span className="rr-mode-name">{mode.name}</span>
              <span className="rr-mode-time">{mode.duration}</span>
            </span>
          </label>
        ))}
      </div>
      <p id="run-format-note" className="rr-mode-note">{game.mode.description} Durée indicative.</p>
    </fieldset>
  );
}
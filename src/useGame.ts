import { useEffect, useReducer } from 'react';
import { Game } from './game/engine';

let instance: Game | null = null;

export function getGame(): Game {
  if (!instance) instance = Game.create();
  return instance;
}

export function useGame(): Game {
  const game = getGame();
  const [, force] = useReducer((x: number) => x + 1, 0);
  useEffect(() => game.subscribe(force), [game]);
  return game;
}

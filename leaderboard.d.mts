import type { RunMode } from '../src/game/runModes';

export const LEADERBOARD_API: '/api/classement';
export const MAX_NICKNAME_LENGTH: 20;
export const MAX_RANKED_SCORE: 8200000000;
export function normalizeNickname(value: unknown): string;
export function isNickname(value: unknown): value is string;
export function isProfileToken(value: unknown): value is string;
export function isLeaderboardMode(value: unknown): value is RunMode;
export const LEADERBOARD_API = '/api/classement';
export const MAX_NICKNAME_LENGTH = 20;
// Stay within JavaScript's exact integer range while allowing long/high-multiplier runs.
// The game has no gameplay score ceiling; Number is used for simulation and scores are stored as decimal strings.\nexport const MAX_RANKED_SCORE = Number.MAX_VALUE;

const NICKNAME_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} .-]{0,18}[\p{L}\p{N}.-]$/u;
const PROFILE_TOKEN_PATTERN = /^[a-f0-9]{64}$/i;
const LEADERBOARD_MODES = new Set(['express', 'classic', 'marathon']);

export function normalizeNickname(value) {
  if (typeof value !== 'string') return '';
  return value
    .normalize('NFKC')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .replace(/\s+/gu, ' ')
    .slice(0, MAX_NICKNAME_LENGTH);
}

export function isNickname(value) {
  return typeof value === 'string'
    && value.length >= 2
    && value.length <= MAX_NICKNAME_LENGTH
    && NICKNAME_PATTERN.test(value);
}

export function isProfileToken(value) {
  return typeof value === 'string' && PROFILE_TOKEN_PATTERN.test(value);
}

export function isLeaderboardMode(value) {
  return typeof value === 'string' && LEADERBOARD_MODES.has(value);
}

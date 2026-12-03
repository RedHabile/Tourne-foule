export const WORDMARK = ['Gate', 'flow'] as const;
export const GAME_NAME = WORDMARK.join('');
export const GAME_MONOGRAM = WORDMARK.map((word) => word[0]).join('');
// Must match public.allowed_guest_emojis() in the database.
export const GUEST_EMOJIS = [
  "🎤", "🦄", "😎", "🤩", "🥳",
  "🐱", "🐶", "🦊", "🐼", "🐸",
  "🦁", "👽", "🤖", "👻", "🌵",
] as const;

export const DEFAULT_GUEST_EMOJI = "🎤";

// Must match public.allowed_reaction_emojis() in the database.
export const REACTION_EMOJIS = [
  "🔥", "🚀", "🎉", "🥳", "❤️",
  "👏", "😍", "🤩", "💯", "⭐",
  "🙌", "🎶", "💃", "🕺", "👑",
] as const;

export const MAX_REACTIONS_PER_SONG = 5;
export const MAX_PENDING_PER_USER = 3;
export const MAX_CO_SINGERS = 3;
export const NAME_MAX_LENGTH = 15;
export const SUGGESTION_MIN_CHARS = 5;
export const SCORE_SCREEN_MS = 7000;
export const INTRO_MS = 4000;

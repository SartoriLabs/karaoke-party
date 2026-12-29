import { NAME_MAX_LENGTH } from "./constants";

// Letters (including accents), numbers and spaces. Mirrors the check in join_room().
const NAME_PATTERN = /^[A-Za-z0-9 À-ÖØ-öø-ÿĀ-ž]+$/;

export function normalizeName(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

/** Returns an error message in Portuguese, or null when the name is valid. */
export function validateName(raw: string): string | null {
  const name = normalizeName(raw);
  if (name.length === 0) return "Digite seu nome.";
  if (name.length > NAME_MAX_LENGTH) return `Máximo de ${NAME_MAX_LENGTH} caracteres.`;
  if (!NAME_PATTERN.test(name)) return "Use só letras, números e espaços.";
  return null;
}

/** Strips characters the name field never accepts, while the user types. */
export function sanitizeNameInput(raw: string): string {
  return raw.replace(/[^A-Za-z0-9 À-ÖØ-öø-ÿĀ-ž]/g, "").slice(0, NAME_MAX_LENGTH);
}

export const USERNAME_PATTERN = /^[a-z0-9_.-]{3,32}$/;

export const PHRASES: Record<"low" | 7 | 8 | 9 | 10, string[]> = {
  low: [
    "Aceita pedidos? Queria pedir para parar!",
    "Talento tá no sangue, só falta circular.",
    "Então você é o Marrone da dupla?",
    "A música no Tom e você no Jerry",
    "Talvez você deva aprender um segundo idioma: o silêncio",
    "Gosta dessa música? Então não canta mais",
    "Que tal uma dupla? Eu canto e você toca",
  ],
  7: [
    "Continua os ensaios no chuveiro",
    "Diamante bruto, falta lapidar",
    "Você anima a festa",
  ],
  8: ["Vamos fazer uma dupla?", "Posso pedir bis?", "Tem talento aí"],
  9: [
    "Profissional não vale",
    "No The Voice, eu virava a cadeira para você!",
    "Garganta de ouro",
  ],
  10: ["Já pensou em gravar um álbum?", "Quando é o próximo show?", "Adele é você?"],
};

/** Average of the votes, or 10 when nobody voted (the TV shows 10/10 then). */
export function scoreOf(voteSum: number, voteCount: number): number {
  return voteCount > 0 ? voteSum / voteCount : 10;
}

/** One decimal, truncation-free rounding: 8.65 -> "8.7". */
export function formatScore(score: number): string {
  return (Math.round(score * 10) / 10).toFixed(1);
}

export function phraseGroup(score: number): keyof typeof PHRASES {
  const whole = Math.floor(Math.round(score * 10) / 10);
  if (whole >= 10) return 10;
  if (whole === 9 || whole === 8 || whole === 7) return whole;
  return "low";
}

export function pickPhrase(score: number, random: () => number = Math.random): string {
  const list = PHRASES[phraseGroup(score)];
  return list[Math.floor(random() * list.length) % list.length];
}

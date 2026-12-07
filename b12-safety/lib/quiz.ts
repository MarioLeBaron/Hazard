/** Quiz gate (client side; the database trigger re-checks on upload). */
export const QUIZ_LEN = 3;

export function score(answers: (number | null)[], key: number[]): number {
  return answers.reduce<number>((s, a, i) => s + (a !== null && a === key[i] ? 1 : 0), 0);
}

export const passed = (answers: (number | null)[], key: number[]) =>
  answers.length === QUIZ_LEN && score(answers, key) === QUIZ_LEN;

/** Index of the first wrong (or missing) answer, or -1. */
export const firstWrong = (answers: (number | null)[], key: number[]) =>
  key.findIndex((k, i) => answers[i] !== k);

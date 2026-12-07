import crypto from "node:crypto";

/** Random 4-digit PIN, skipping easy guesses (0000, 1111, 1234, 4321…). */
export function randomPin(): string {
  for (;;) {
    const p = String(crypto.randomInt(0, 10000)).padStart(4, "0");
    if (!isWeakPin(p)) return p;
  }
}

export function isWeakPin(p: string): boolean {
  const d = p.split("").map(Number);
  const same = d.every((x) => x === d[0]);
  const up = d.every((x, i) => i === 0 || x === d[i - 1] + 1);
  const down = d.every((x, i) => i === 0 || x === d[i - 1] - 1);
  return same || up || down;
}

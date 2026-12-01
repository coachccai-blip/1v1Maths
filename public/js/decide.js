// Règle de victoire d'un duel (fonction pure, partagée et testée).

/**
 * Détermine le vainqueur : 1 si `a` gagne, -1 si `b` gagne, 0 en cas d'égalité.
 * Fonction pure : les deux joueurs d'un duel en ligne aboutissent au même verdict.
 */
export function decide(fmt, a, b) {
  if (fmt.type !== 'timed') {
    const ev = (s) => {
      const r = s.reachedAt ?? Infinity;
      const e = s.eliminatedAt ?? Infinity;
      return r <= e ? { t: r, good: true } : { t: e, good: false };
    };
    const ea = ev(a);
    const eb = ev(b);
    if (ea.t !== Infinity || eb.t !== Infinity) {
      if (ea.t < eb.t) return ea.good ? 1 : -1;
      if (eb.t < ea.t) return eb.good ? -1 : 1;
      if (ea.good !== eb.good) return ea.good ? 1 : -1;
    }
  }
  if (a.correct !== b.correct) return a.correct > b.correct ? 1 : -1;
  const pa = a.attempts ? a.correct / a.attempts : 0;
  const pb = b.attempts ? b.correct / b.attempts : 0;
  if (Math.abs(pa - pb) > 1e-9) return pa > pb ? 1 : -1;
  return 0;
}

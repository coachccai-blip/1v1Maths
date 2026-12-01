// Bots : définis par un temps de réponse (fourchette en ms) et un taux d'erreur.
// Ils tournent entièrement sur l'appareil et ne « voient » pas le score du joueur.

export const PENALTY_MS = 1000;

export const BOTS = [
  { id: 'pip', name: 'Pip', emoji: '🐣', tagKey: 'bot.tag.pip', levels: [1], t: [5000, 7000], err: 0.2 },
  { id: 'nova', name: 'Nova', emoji: '🌟', tagKey: 'bot.tag.nova', levels: [1, 2], t: [3500, 5000], err: 0.12 },
  { id: 'atlas', name: 'Atlas', emoji: '🗿', tagKey: 'bot.tag.atlas', levels: [2, 3], t: [2500, 3500], err: 0.08 },
  { id: 'vega', name: 'Vega', emoji: '⚡', tagKey: 'bot.tag.vega', levels: [3, 4], t: [1800, 2500], err: 0.04 },
  { id: 'zero', name: 'Zero', emoji: '🤖', tagKey: 'bot.tag.zero', levels: [4], t: [1200, 1800], err: 0.01 },
];

// Bot adaptatif : ajuste sa vitesse aux 5 derniers matchs pour viser ~50 % de victoires.
export const MIRROR = {
  id: 'miroir', name: 'Miroir', emoji: '🪞', tagKey: 'bot.tag.miroir', levels: [1, 2, 3, 4], t: [2600, 3600], err: 0.06,
};

export const getBot = (id) => (id === MIRROR.id ? MIRROR : BOTS.find((b) => b.id === id));

/** Facteur de vitesse du Miroir à partir de l'historique (1 = victoire du joueur). */
export function nextMirrorFactor(factor, history) {
  const last = history.slice(-5);
  if (!last.length) return factor;
  const rate = last.reduce((s, x) => s + x, 0) / last.length;
  let f = factor;
  if (rate > 0.5) f *= 0.85; // le joueur gagne trop : le Miroir accélère
  else if (rate < 0.5) f *= 1.15; // le joueur perd trop : le Miroir ralentit
  return Math.min(3, Math.max(0.3, f));
}

/** Temps de réflexion d'un bot pour une question, en ms (plus long si difficile). */
export function thinkTime(bot, q, factor = 1, rand = Math.random) {
  const [lo, hi] = bot.t;
  let t = lo + rand() * (hi - lo);
  if (q.hard) t *= 1.3;
  return t * factor;
}

/**
 * Adversaire simulé qui avance dans la même série que le joueur.
 * update(elapsed) fait progresser l'état jusqu'à l'instant donné.
 */
export function createBotOpponent(bot, series, format, { factor = 1, rand = Math.random } = {}) {
  const state = { idx: 0, correct: 0, attempts: 0, reachedAt: null, eliminatedAt: null, done: false };
  let nextAt = thinkTime(bot, series.at(0), factor, rand);
  return {
    kind: 'bot',
    name: bot.name,
    avatar: bot.emoji,
    state,
    update(elapsed) {
      while (!state.done && elapsed >= nextAt) {
        const q = series.at(state.idx);
        state.attempts++;
        if (rand() < bot.err) {
          if (format.type === 'sudden') { state.eliminatedAt = nextAt; state.done = true; break; }
          // Même pénalité que le joueur, puis nouvelle tentative (un peu plus rapide)
          nextAt += PENALTY_MS + thinkTime(bot, q, factor, rand) * 0.6;
        } else {
          state.correct++;
          state.idx++;
          if ((format.type === 'race' || format.type === 'sudden') && state.correct >= format.n) {
            state.reachedAt = nextAt;
            state.done = true;
            break;
          }
          nextAt += thinkTime(bot, series.at(state.idx), factor, rand);
        }
      }
    },
    stop() { state.done = true; },
  };
}

/** Fantôme d'un défi asynchrone : rejoue la chronologie enregistrée du challenger. */
export function createGhostOpponent(challenge) {
  const state = { idx: 0, correct: 0, attempts: 0, reachedAt: null, eliminatedAt: null, done: false };
  const events = challenge.events; // [[t, ok], ...] en ms
  let k = 0;
  return {
    kind: 'ghost',
    name: challenge.name,
    avatar: challenge.avatar,
    state,
    update(elapsed) {
      while (k < events.length && events[k][0] <= elapsed) {
        const [t, ok] = events[k++];
        state.attempts++;
        if (ok) { state.correct++; state.idx++; }
        else if (challenge.format.type === 'sudden') { state.eliminatedAt = t; state.done = true; }
        if (challenge.reachedAt != null && state.correct >= challenge.format.n) { state.reachedAt = challenge.reachedAt; state.done = true; }
      }
    },
    stop() { state.done = true; },
  };
}

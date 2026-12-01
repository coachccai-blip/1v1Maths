// Moteur de questions : génération déterministe à partir d'une graine.
// Deux joueurs qui partagent la même graine, les mêmes opérations et le même
// niveau reçoivent exactement la même série.

export const OPS = ['add', 'sub', 'mul', 'div'];
export const SYMBOL = { add: '+', sub: '−', mul: '×', div: '÷' };
export const LEVELS = [1, 2, 3, 4];

/** Générateur pseudo-aléatoire rapide et reproductible. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export const randomSeed = () => (Math.random() * 2 ** 32) >>> 0;

const ri = (r, min, max) => min + Math.floor(r() * (max - min + 1));

function isHard(op, a, b) {
  switch (op) {
    case 'add': return a >= 100 || (a % 10) + (b % 10) >= 10;
    case 'sub': return a >= 100 || a % 10 < b % 10;
    case 'mul': return a >= 11 || b >= 11 || (a >= 6 && a <= 9 && b >= 6 && b <= 9);
    case 'div': return a >= 100 || b >= 6;
    default: return false;
  }
}

export function makeQuestion(op, a, b, level) {
  const answer = op === 'add' ? a + b : op === 'sub' ? a - b : op === 'mul' ? a * b : a / b;
  return {
    op, a, b, level, answer,
    text: `${a} ${SYMBOL[op]} ${b}`,
    key: `${a}${SYMBOL[op]}${b}`,
    hard: isHard(op, a, b),
  };
}

/** Renvoie [a, b] pour une opération et un niveau. */
function operands(op, level, r) {
  const R = (min, max) => ri(r, min, max);
  const swap = (x, y) => (r() < 0.5 ? [x, y] : [y, x]);
  switch (op) {
    case 'add':
      if (level === 1) return [R(1, 9), R(1, 9)];
      if (level === 2) return [R(10, 99), R(2, 9)];
      if (level === 3) return [R(10, 99), R(10, 99)];
      return [R(100, 999), r() < 0.5 ? R(10, 99) : R(100, 999)];
    case 'sub': {
      if (level === 1) { const a = R(2, 20); return [a, R(1, Math.min(a, 10))]; }
      if (level === 2) return [R(11, 99), R(2, 9)];
      if (level === 3) { const a = R(21, 99); return [a, R(10, a - 1)]; }
      const a = R(101, 999);
      return [a, r() < 0.5 ? R(10, 99) : R(100, a - 1)];
    }
    case 'mul':
      if (level === 1) return swap(R(1, 5), R(1, 10));
      if (level === 2) return swap(R(2, 10), R(2, 10));
      if (level === 3) return r() < 0.5 ? swap(R(2, 12), R(2, 12)) : swap(R(11, 99), R(2, 9));
      return [R(11, 99), R(11, 99)];
    case 'div': {
      let d, q;
      if (level === 1) { d = R(1, 5); q = R(1, 10); }
      else if (level === 2) { d = R(2, 10); q = R(2, 10); }
      else if (level === 3) { d = R(2, 9); q = R(Math.max(2, Math.ceil(10 / d)), Math.floor(99 / d)); }
      else { d = r() < 0.5 ? R(2, 9) : R(11, 99); q = R(Math.max(2, Math.ceil(100 / d)), Math.floor(999 / d)); }
      // Division toujours exacte : on part du produit.
      return [d * q, d];
    }
  }
  throw new Error('Opération inconnue : ' + op);
}

/** Cas triviaux interdits au-delà du niveau 1 (× 1, + 0, ÷ 1, résultat nul…). */
function isTrivial(op, a, b) {
  if (a === 0 || b === 0) return true;
  if ((op === 'mul' || op === 'div') && (a === 1 || b === 1)) return true;
  if (op === 'div' && a === b) return true;
  if (op === 'sub' && a === b) return true;
  return false;
}

export function generateQuestion(r, ops, level, prev) {
  for (let tries = 0; tries < 60; tries++) {
    const op = ops[Math.floor(r() * ops.length)];
    const [a, b] = operands(op, level, r);
    if (level > 1 && isTrivial(op, a, b)) continue;
    const q = makeQuestion(op, a, b, level);
    if (prev && prev.key === q.key) continue; // jamais deux fois la même d'affilée
    return q;
  }
  // Repli théorique (ne devrait pas arriver)
  return makeQuestion('add', 2, 3, level);
}

/**
 * Série paresseuse et reproductible : at(i) renvoie toujours la même question
 * pour une même graine.
 */
export function createSeries({ seed, ops, level }) {
  const r = mulberry32(seed);
  const list = [];
  const safeOps = ops && ops.length ? ops : OPS;
  return {
    seed, ops: safeOps, level,
    at(i) {
      while (list.length <= i) list.push(generateQuestion(r, safeOps, level, list[list.length - 1]));
      return list[i];
    },
  };
}

/** Série construite à partir des points faibles du joueur (« Réviser mes erreurs »). */
export function createReviewSeries(items, seed = randomSeed()) {
  const r = mulberry32(seed);
  const pool = items.map((it) => makeQuestion(it.op, it.a, it.b, it.level));
  const list = [];
  return {
    seed, ops: [...new Set(pool.map((q) => q.op))], level: 0,
    at(i) {
      while (list.length <= i) {
        const prev = list[list.length - 1];
        let q;
        for (let k = 0; k < 10; k++) {
          q = pool[Math.floor(r() * pool.length)];
          if (!prev || pool.length === 1 || q.key !== prev.key) break;
        }
        list.push(q);
      }
      return list[i];
    },
  };
}

/**
 * Série adaptative pour le test de positionnement : le niveau monte après
 * deux bonnes réponses rapides et descend après une erreur.
 */
export function createPlacementSeries(seed = randomSeed()) {
  const r = mulberry32(seed);
  const list = [];
  const state = { level: 1, streak: 0, maxLevel: 1, points: 0 };
  return {
    seed, ops: OPS, level: 1, state,
    at(i) {
      while (list.length <= i) list.push(generateQuestion(r, OPS, state.level, list[list.length - 1]));
      return list[i];
    },
    feedback(ok, ms, q) {
      if (ok) {
        state.points += q.level;
        if (ms < 5000) state.streak++;
        if (state.streak >= 2 && state.level < 4) { state.level++; state.streak = 0; }
        state.maxLevel = Math.max(state.maxLevel, state.level);
      } else {
        state.streak = 0;
        if (state.level > 1) state.level--;
      }
    },
  };
}

/** Graine commune du défi du jour (identique pour tout le monde). */
export function dailySeed(dateKey) {
  return hashString('defi-du-jour:' + dateKey);
}

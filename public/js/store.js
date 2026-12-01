// Données du joueur, stockées localement (localStorage).
import { BOTS } from './bots.js';

const KEY = 'calc1v1.data.v1';
const FRIEND_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export const AVATARS = ['🦊', '🐼', '🐯', '🐸', '🐙', '🦄', '🐲', '🦉', '🐢', '🐝', '🐧', '🦁', '🐨', '🐬', '🚀', '🌈'];

export function randomCode(len = 6) {
  let s = '';
  const buf = new Uint32Array(len);
  crypto.getRandomValues(buf);
  for (let i = 0; i < len; i++) s += FRIEND_ALPHABET[buf[i] % FRIEND_ALPHABET.length];
  return s;
}

export const normalizeCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
export const isValidCode = (s) => new RegExp(`^[${FRIEND_ALPHABET}]{6}$`).test(s);

export function dateKey(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Clé de la semaine (lundi) : le classement hebdomadaire repart à zéro le lundi. */
export function weekKey(d = new Date()) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const day = (x.getDay() + 6) % 7; // 0 = lundi
  x.setDate(x.getDate() - day);
  return dateKey(x);
}

const emptyWDL = () => ({ w: 0, l: 0, d: 0 });

function defaults() {
  return {
    version: 1,
    profile: null, // { name, avatar, minor, consent, friendCode, createdAt }
    settings: { autoValidate: true, sound: true, vibration: true, colorblind: false, contrast: false },
    xp: 0,
    elo: 1000,
    eloWeek: { week: weekKey(), delta: 0 },
    stats: {}, // op -> level -> { att, ok, time }
    daily: {}, // date -> op -> { ok, time }
    errors: {}, // key -> { n, op, a, b, level, text, answer, last }
    bots: {}, // botId -> {w,l,d}
    botsBeaten: [],
    unlockedIdx: 0, // index du bot le plus fort accessible
    mirror: { factor: 1, history: [] },
    h2h: {}, // bilan contre chaque ami : id -> { name, w, l, d }
    duels: { bot: emptyWDL(), friend: emptyWDL() },
    counters: { ok: { add: 0, sub: 0, mul: 0, div: 0 }, duelsWon: 0, games: 0 },
    badges: {}, // id -> date
    streak: { count: 0, best: 0, last: null },
    dailyChallenge: {}, // date -> { correct, ms }
    placement: null, // { level, botIdx, at }
    lastTraining: { ops: ['add'], level: 1, format: 'q10' },
    lastBot: {}, // botId -> { ops, level }
    lastRoom: { ops: ['add', 'sub', 'mul', 'div'], level: 2, type: 'race', n: 10 },
    updatedAt: 0,
  };
}

function merge(base, saved) {
  if (!saved || typeof saved !== 'object') return base;
  for (const k of Object.keys(saved)) {
    const v = saved[k];
    if (v && typeof v === 'object' && !Array.isArray(v) && base[k] && typeof base[k] === 'object' && !Array.isArray(base[k])) {
      base[k] = merge(base[k], v);
    } else {
      base[k] = v;
    }
  }
  return base;
}

function load() {
  try {
    return merge(defaults(), JSON.parse(localStorage.getItem(KEY) || 'null'));
  } catch {
    return defaults();
  }
}

export const data = load();
const listeners = new Set();

let saveTimer = null;
function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* stockage plein ou désactivé */ }
  }, 50);
}

/** Enregistre une modification locale (horodatée pour la synchronisation). */
export function save() {
  data.updatedAt = Date.now();
  persist();
  listeners.forEach((fn) => fn(data, { local: true }));
}

/** Remplace toutes les données (connexion à un compte, déconnexion). */
export function replaceData(obj) {
  for (const k of Object.keys(data)) delete data[k];
  Object.assign(data, merge(defaults(), obj || {}));
  persist();
  listeners.forEach((fn) => fn(data, { local: false }));
}

/** Copie sérialisable des données à envoyer au serveur. */
export function snapshot() {
  const copy = JSON.parse(JSON.stringify(data));
  delete copy.pendingSync;
  return copy;
}
export const onChange = (fn) => (listeners.add(fn), () => listeners.delete(fn));

export function resetAll() {
  localStorage.removeItem(KEY);
  location.reload();
}

/* ---------- Profil ---------- */

export const hasProfile = () => !!(data.profile && data.profile.name);
export const displayName = () => (data.profile && data.profile.name) || 'Joueur';
export const avatar = () => (data.profile && data.profile.avatar) || AVATARS[0];

/** Fonctions sociales : compte (pseudo) requis ; moins de 15 ans → accord parental. */
export const socialAllowed = () => hasProfile() && (!data.profile.minor || data.profile.consent);

/* ---------- XP & niveau ---------- */

export function playerLevel(xp = data.xp) {
  let level = 1;
  let need = 100;
  let rest = xp;
  while (rest >= need) { rest -= need; level++; need = 100 + (level - 1) * 50; }
  return { level, progress: rest / need, rest, need };
}

/* ---------- Statistiques ---------- */

export function recordAnswer(q, ok, ms) {
  if (!q || !q.op) return;
  const lv = q.level || 0;
  const s = (data.stats[q.op] ||= {});
  const c = (s[lv] ||= { att: 0, ok: 0, time: 0 });
  c.att++;
  if (ok) {
    c.ok++;
    c.time += ms;
    data.counters.ok[q.op] = (data.counters.ok[q.op] || 0) + 1;
    const day = (data.daily[dateKey()] ||= {});
    const dd = (day[q.op] ||= { ok: 0, time: 0 });
    dd.ok++;
    dd.time += ms;
  } else {
    const e = (data.errors[q.key] ||= { n: 0, op: q.op, a: q.a, b: q.b, level: q.level || 1, text: q.text, answer: q.answer });
    e.n++;
    e.last = Date.now();
  }
}

/** Une bonne réponse en révision réduit le poids de l'erreur. */
export function forgiveError(q) {
  const e = data.errors[q.key];
  if (!e) return;
  e.n -= 1;
  if (e.n <= 0) delete data.errors[q.key];
}

export function weakPoints(limit = 5) {
  return Object.values(data.errors).sort((a, b) => b.n - a.n || b.last - a.last).slice(0, limit);
}

export function opSummary(op) {
  const s = data.stats[op] || {};
  let att = 0, ok = 0, time = 0;
  const byLevel = {};
  for (const lv of Object.keys(s)) {
    const c = s[lv];
    att += c.att; ok += c.ok; time += c.time;
    byLevel[lv] = { precision: c.att ? c.ok / c.att : null, avg: c.ok ? c.time / c.ok : null, att: c.att };
  }
  return { att, ok, precision: att ? ok / att : null, avg: ok ? time / ok : null, byLevel };
}

/** Temps moyen par bonne réponse, jour par jour, sur 30 jours. */
export function speedHistory(op, days = 30) {
  const out = [];
  const d = new Date();
  d.setDate(d.getDate() - (days - 1));
  for (let i = 0; i < days; i++) {
    const k = dateKey(d);
    const c = data.daily[k]?.[op];
    out.push({ date: k, avg: c && c.ok ? c.time / c.ok : null });
    d.setDate(d.getDate() + 1);
  }
  return out;
}

function pruneDaily() {
  const keys = Object.keys(data.daily).sort();
  while (keys.length > 60) delete data.daily[keys.shift()];
}

/* ---------- Streak ---------- */

export function touchStreak() {
  const today = dateKey();
  const st = data.streak;
  if (st.last === today) return;
  const y = new Date();
  y.setDate(y.getDate() - 1);
  st.count = st.last === dateKey(y) ? st.count + 1 : 1;
  st.best = Math.max(st.best, st.count);
  st.last = today;
}

export function currentStreak() {
  const st = data.streak;
  const y = new Date();
  y.setDate(y.getDate() - 1);
  return st.last === dateKey() || st.last === dateKey(y) ? st.count : 0;
}

/* ---------- Elo ---------- */

export function rollWeek() {
  const wk = weekKey();
  if (data.eloWeek.week !== wk) data.eloWeek = { week: wk, delta: 0 };
}

export function eloDelta(me, opp, score, k = 32) {
  const expected = 1 / (1 + 10 ** ((opp - me) / 400));
  return k * (score - expected);
}

export function applyElo(oppElo, score) {
  rollWeek();
  const d = eloDelta(data.elo, oppElo, score);
  data.elo += d;
  data.eloWeek.delta += d;
  return d;
}

/* ---------- Résultats de partie ---------- */

const BADGES = [
  { id: 'first', test: (d) => d.counters.games >= 1 },
  { id: 'add100', test: (d) => d.counters.ok.add >= 100 },
  { id: 'sub100', test: (d) => d.counters.ok.sub >= 100 },
  { id: 'mul100', test: (d) => d.counters.ok.mul >= 100 },
  { id: 'div100', test: (d) => d.counters.ok.div >= 100 },
  { id: 'duel10', test: (d) => d.counters.duelsWon >= 10 },
  { id: 'zero', test: (d) => d.botsBeaten.includes('zero') },
  { id: 'streak7', test: (d) => d.streak.best >= 7 },
  { id: 'friendWin', test: (d) => d.duels.friend.w >= 1 },
  { id: 'daily', test: (d) => Object.keys(d.dailyChallenge).length >= 1 },
  { id: 'perfect', test: (_d, r) => r && r.mode === 'training' && r.me.attempts >= 20 && r.me.correct === r.me.attempts },
  { id: 'flash', test: (_d, r) => r && r.me.correct >= 10 && r.me.avgMs != null && r.me.avgMs < 1500 },
];
export const BADGE_IDS = BADGES.map((b) => b.id);

function checkBadges(result) {
  const won = [];
  for (const b of BADGES) {
    if (!data.badges[b.id] && b.test(data, result)) {
      data.badges[b.id] = dateKey();
      won.push(b.id);
    }
  }
  return won;
}

/**
 * Comptabilise une partie terminée : XP, streak, bilans, déblocages, Elo, badges.
 * Renvoie les nouveautés (badges, bots débloqués, variation d'Elo…).
 */
export function commitResult(result) {
  const news = { badges: [], unlocked: null, eloDelta: null, xp: 0 };
  data.counters.games++;
  touchStreak();
  pruneDaily();

  let xp = result.me.correct * 10;
  if (result.outcome === 'win') xp += 50;
  else if (result.outcome === 'draw') xp += 20;
  data.xp += xp;
  news.xp = xp;

  if (result.outcome === 'win') data.counters.duelsWon++;
  const key = result.outcome === 'win' ? 'w' : result.outcome === 'loss' ? 'l' : 'd';

  if (result.mode === 'bot' && result.outcome) {
    data.duels.bot[key]++;
    const rec = (data.bots[result.botId] ||= emptyWDL());
    rec[key]++;
    if (result.botId === 'miroir') {
      data.mirror.history = [...data.mirror.history, result.outcome === 'win' ? 1 : result.outcome === 'loss' ? 0 : 0.5].slice(-5);
    } else if (result.outcome === 'win') {
      if (!data.botsBeaten.includes(result.botId)) data.botsBeaten.push(result.botId);
      const idx = BOTS.findIndex((b) => b.id === result.botId);
      if (idx + 1 < BOTS.length && data.unlockedIdx < idx + 1) {
        data.unlockedIdx = idx + 1;
        news.unlocked = BOTS[idx + 1].id;
      }
    }
  }

  if (result.mode === 'friend' && result.outcome) {
    data.duels.friend[key]++;
    if (result.opp.id) {
      const h = (data.h2h[result.opp.id] ||= emptyWDL());
      h.name = result.opp.name;
      h[key]++;
    }
    if (result.ranked) {
      const score = result.outcome === 'win' ? 1 : result.outcome === 'loss' ? 0 : 0.5;
      news.eloDelta = applyElo(result.opp.elo || 1000, score);
    }
  }

  if (result.mode === 'daily' && !data.dailyChallenge[result.dateKey]) {
    data.dailyChallenge[result.dateKey] = { correct: result.me.correct, ms: Math.round(result.durationMs) };
    news.dailyOfficial = true;
  }

  news.badges = checkBadges(result);
  save();
  return news;
}

export function isBotUnlocked(idx) {
  return idx <= Math.max(data.unlockedIdx, data.placement?.botIdx ?? 0);
}

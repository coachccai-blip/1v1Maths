// Client de l'API Netlify (/api/*) : compte, synchronisation, amis, invitations.
import { data, save, replaceData, snapshot, onChange } from './store.js';

const TOKEN_KEY = 'calc1v1.token';
const USER_KEY = 'calc1v1.user';

export const session = {
  token: localStorage.getItem(TOKEN_KEY) || null,
  user: JSON.parse(localStorage.getItem(USER_KEY) || 'null'),
};

export class ApiError extends Error {
  constructor(code, status) { super(code); this.code = code; this.status = status; }
}

async function call(method, path, payload) {
  let res;
  try {
    res = await fetch('/api' + path, {
      method,
      headers: {
        'content-type': 'application/json',
        ...(session.token ? { authorization: 'Bearer ' + session.token } : {}),
      },
      body: payload === undefined ? undefined : JSON.stringify(payload),
    });
  } catch {
    throw new ApiError('network', 0);
  }
  let out = null;
  const isJson = (res.headers.get('content-type') || '').includes('application/json');
  if (isJson) { try { out = await res.json(); } catch { out = null; } }
  if (!res.ok || !isJson) {
    // 404 HTML = Functions non déployées (ex. glisser-déposer sans back-end).
    const code = out?.error || (res.status === 404 ? 'no_backend' : 'server');
    if (res.status === 401 && code === 'auth') onAuthLost();
    throw new ApiError(code, res.status);
  }
  return out;
}

function persistSession() {
  if (session.token) localStorage.setItem(TOKEN_KEY, session.token); else localStorage.removeItem(TOKEN_KEY);
  if (session.user) localStorage.setItem(USER_KEY, JSON.stringify(session.user)); else localStorage.removeItem(USER_KEY);
}

let authLostHandler = null;
export const onAuthLostDo = (fn) => { authLostHandler = fn; };
function onAuthLost() {
  session.token = null;
  session.user = null;
  persistSession();
  if (authLostHandler) authLostHandler();
}

export const isLoggedIn = () => !!(session.token && session.user);

function adoptLogin(res) {
  session.token = res.token;
  session.user = res.user;
  persistSession();
  syncProfileIntoData();
  if (res.data) replaceData(res.data);
  else save();
  lastPushed = 0;
  schedulePush(0);
}

export function syncProfileIntoData() {
  const u = session.user;
  if (!u) return;
  data.profile = { id: u.id, name: u.pseudo, avatar: u.avatar, minor: u.minor, consent: u.consent, friendCode: u.code, email: u.email };
}

export async function signup(form) {
  // La progression déjà faite sur cet appareil (hors compte) est reprise.
  const local = data.counters.games > 0 ? snapshot() : null;
  const res = await call('POST', '/signup', { ...form, data: local });
  adoptLogin(res);
  return res.user;
}

export async function login(loginId, password) {
  const res = await call('POST', '/login', { login: loginId, password });
  adoptLogin(res);
  return res.user;
}

export async function logout() {
  try { await pushNow(); } catch { /* hors ligne */ }
  try { await call('POST', '/logout'); } catch { /* ignoré */ }
  session.token = null;
  session.user = null;
  persistSession();
  replaceData(null);
}

/** Au démarrage : récupère le compte et réconcilie les données (la plus récente gagne). */
export async function refreshMe() {
  if (!session.token) return null;
  const res = await call('GET', '/me');
  session.user = res.user;
  persistSession();
  syncProfileIntoData();
  const remote = res.data;
  if (remote && (remote.updatedAt || 0) > (data.updatedAt || 0)) {
    replaceData(remote);
    syncProfileIntoData();
  } else if (!remote || (data.updatedAt || 0) > (remote.updatedAt || 0)) {
    schedulePush(0);
  }
  return res.user;
}

export async function updateProfile(patch) {
  const res = await call('PUT', '/profile', patch);
  session.user = res.user;
  persistSession();
  syncProfileIntoData();
  save();
  return res.user;
}

export async function deleteAccount(password) {
  await call('DELETE', '/account', { password });
  session.token = null;
  session.user = null;
  persistSession();
  replaceData(null);
}

/* ---------- Synchronisation de la progression ---------- */

let pushTimer = null;
let lastPushed = 0;
let pushing = false;

export function schedulePush(delay = 2500) {
  if (!isLoggedIn()) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => pushNow().catch(() => {}), delay);
}

export async function pushNow() {
  if (!isLoggedIn() || pushing) return;
  if ((data.updatedAt || 0) <= lastPushed) return;
  pushing = true;
  try {
    const stamp = data.updatedAt;
    await call('PUT', '/data', { data: snapshot() });
    lastPushed = stamp;
    data.pendingSync = false;
  } catch (e) {
    data.pendingSync = true;
    throw e;
  } finally {
    pushing = false;
  }
}

onChange((_d, meta) => { if (meta?.local) schedulePush(); });
window.addEventListener('online', () => schedulePush(500));
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') pushNow().catch(() => {});
});

/* ---------- Social ---------- */

export const social = {
  enabled: true,
  friends: [],
  requests: [],
  invites: [],
  responses: [],
  lastPoll: 0,
  error: null,
};
const socialListeners = new Set();
export const onSocial = (fn) => (socialListeners.add(fn), () => socialListeners.delete(fn));

export async function poll() {
  if (!isLoggedIn() || !navigator.onLine) return social;
  try {
    const res = await call('GET', '/poll');
    Object.assign(social, {
      enabled: res.social,
      friends: res.friends.sort((a, b) => (b.online - a.online) || a.pseudo.localeCompare(b.pseudo)),
      requests: res.requests,
      invites: res.invites,
      responses: res.responses,
      lastPoll: Date.now(),
      error: null,
    });
  } catch (e) {
    social.error = e.code;
  }
  socialListeners.forEach((fn) => fn(social));
  return social;
}

let pollTimer = null;
let pollEvery = 15000;
export function startPolling(ms = 15000) {
  pollEvery = ms;
  clearTimeout(pollTimer);
  const loop = async () => {
    if (document.visibilityState === 'visible') await poll();
    pollTimer = setTimeout(loop, pollEvery);
  };
  loop();
}
export const setPollRate = (ms) => { if (ms !== pollEvery) startPolling(ms); };
export const stopPolling = () => clearTimeout(pollTimer);

export const friendRequest = (target) => call('POST', '/friends/request', { target });
export const respondRequest = (from, accept) => call('POST', '/friends/respond', { from, accept });
export const removeFriend = (id, block = false) => call('POST', '/friends/remove', { id, block });
export const sendInvite = (to, room, settings) => call('POST', '/invite', { to, room, settings });
export const respondInvite = (from, accept) => call('POST', '/invite/respond', { from, accept });
export const cancelInvite = (to) => call('POST', '/invite/cancel', { to });

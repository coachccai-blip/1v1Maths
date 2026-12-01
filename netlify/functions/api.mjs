// API 1v1 Maths — Netlify Functions (v2) + Netlify Blobs.
//
// Clés du store « 1v1maths » (cohérence forte) :
//   user/<uid>                 compte (pseudo, e-mail, hash du mot de passe…)
//   idx/pseudo/<pseudo>        → uid   (unicité du pseudo)
//   idx/email/<email>          → uid   (unicité de l'e-mail)
//   idx/code/<CODE>            → uid   (code ami)
//   sess/<token>               session { uid, exp }
//   data/<uid>                 progression du joueur (stats, XP, Elo, bots…)
//   pub/<uid>                  profil public + dernière activité (statut en ligne)
//   social/<uid>               { friends: {uid: since}, blocked: {uid: since} }
//   req/<to>/<from>            demande d'ami en attente
//   inv/<to>/<from>            invitation à un duel (expire après 60 s)
//   invres/<from>/<to>         réponse à une invitation (refus)
//   fail/<login>               tentatives de connexion échouées

import { getStore } from '@netlify/blobs';
import { randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCb);

export const config = { path: '/api/*' };

const SESSION_DAYS = 90;
const ONLINE_MS = 45_000;
const INVITE_MS = 60_000;
const MAX_DATA_BYTES = 300_000;
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const AVATARS = ['🦊', '🐼', '🐯', '🐸', '🐙', '🦄', '🐲', '🦉', '🐢', '🐝', '🐧', '🦁', '🐨', '🐬', '🚀', '🌈'];

const store = () => getStore({ name: '1v1maths', consistency: 'strong' });

/* ---------- Utilitaires HTTP ---------- */

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

class HttpError extends Error {
  constructor(status, code) { super(code); this.status = status; this.code = code; }
}
const fail = (status, code) => { throw new HttpError(status, code); };

async function body(req) {
  try { return await req.json(); } catch { return {}; }
}

/* ---------- Comptes ---------- */

const PSEUDO_RE = /^[\p{L}\p{N}_-]{3,16}$/u;
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
const lower = (s) => String(s || '').trim().toLowerCase();

function randomCode(len = 6) {
  const buf = randomBytes(len);
  let s = '';
  for (let i = 0; i < len; i++) s += CODE_ALPHABET[buf[i] % CODE_ALPHABET.length];
  return s;
}

async function hashPassword(password, saltHex = randomBytes(16).toString('hex')) {
  const key = await scrypt(password, Buffer.from(saltHex, 'hex'), 64, { N: 16384, r: 8, p: 1 });
  return { salt: saltHex, hash: key.toString('hex') };
}

async function verifyPassword(password, user) {
  const { hash } = await hashPassword(password, user.salt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(user.hash, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

function publicUser(u) {
  return { id: u.id, pseudo: u.pseudo, email: u.email || null, avatar: u.avatar, minor: !!u.minor, consent: !!u.consent, code: u.code, createdAt: u.createdAt };
}

async function newSession(s, uid) {
  const token = randomBytes(32).toString('hex');
  await s.setJSON(`sess/${token}`, { uid, exp: Date.now() + SESSION_DAYS * 864e5 });
  return token;
}

async function auth(req, s) {
  const h = req.headers.get('authorization') || '';
  const token = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
  if (!/^[a-f0-9]{64}$/.test(token)) fail(401, 'auth');
  const sess = await s.get(`sess/${token}`, { type: 'json' });
  if (!sess || sess.exp < Date.now()) fail(401, 'auth');
  const user = await s.get(`user/${sess.uid}`, { type: 'json' });
  if (!user) fail(401, 'auth');
  return { user, token };
}

/** Les moins de 15 ans sans accord parental n'ont pas accès aux fonctions sociales. */
const socialOk = (u) => !u.minor || u.consent;

/* ---------- Profil public / statut ---------- */

function levelFromXp(xp = 0) {
  let level = 1, need = 100, rest = xp;
  while (rest >= need) { rest -= need; level++; need = 100 + (level - 1) * 50; }
  return level;
}

function weekKey(d = new Date()) {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7));
  return x.toISOString().slice(0, 10);
}

function buildPub(user, data, prev = {}) {
  const today = new Date().toISOString().slice(0, 10);
  const d = data || {};
  const daily = d.dailyChallenge || {};
  const lastDaily = Object.keys(daily).sort().pop();
  return {
    id: user.id,
    pseudo: user.pseudo,
    avatar: user.avatar,
    code: user.code,
    minor: !!user.minor,
    elo: Math.round(d.elo ?? prev.elo ?? 1000),
    week: d.eloWeek?.week ?? prev.week ?? weekKey(),
    weekDelta: Math.round(d.eloWeek?.delta ?? prev.weekDelta ?? 0),
    level: levelFromXp(d.xp ?? 0) || prev.level || 1,
    botsBeaten: Array.isArray(d.botsBeaten) ? d.botsBeaten.length : prev.botsBeaten ?? 0,
    daily: lastDaily ? { date: lastDaily, ...daily[lastDaily] } : prev.daily ?? null,
    lastSeen: prev.lastSeen ?? Date.now(),
    today,
  };
}

async function touch(s, user, force = false) {
  const pub = (await s.get(`pub/${user.id}`, { type: 'json' })) || buildPub(user, null);
  if (force || Date.now() - (pub.lastSeen || 0) > 15_000) {
    pub.lastSeen = Date.now();
    pub.pseudo = user.pseudo;
    pub.avatar = user.avatar;
    await s.setJSON(`pub/${user.id}`, pub);
  }
  return pub;
}

async function getSocial(s, uid) {
  return (await s.get(`social/${uid}`, { type: 'json' })) || { friends: {}, blocked: {} };
}

async function friendView(s, uid) {
  const pub = await s.get(`pub/${uid}`, { type: 'json' });
  if (!pub) return null;
  return {
    id: pub.id, pseudo: pub.pseudo, avatar: pub.avatar, code: pub.code,
    elo: pub.elo, week: pub.week, weekDelta: pub.week === weekKey() ? pub.weekDelta : 0,
    level: pub.level, daily: pub.daily, online: Date.now() - (pub.lastSeen || 0) < ONLINE_MS,
  };
}

async function listKeys(s, prefix) {
  const { blobs } = await s.list({ prefix });
  return blobs.map((b) => b.key);
}

/* ---------- Routes ---------- */

const routes = {
  'POST /signup': async (req, s) => {
    const b = await body(req);
    const pseudo = String(b.pseudo || '').trim();
    const email = lower(b.email);
    const password = String(b.password || '');
    if (!PSEUDO_RE.test(pseudo)) fail(400, 'pseudo_invalid');
    if (email && !EMAIL_RE.test(email)) fail(400, 'email_invalid');
    if (password.length < 6 || password.length > 128) fail(400, 'password_short');
    const minor = !!b.minor;
    const consent = minor ? !!b.consent : true;

    const id = randomBytes(12).toString('hex');
    // Réservation atomique du pseudo (et de l'e-mail) : échoue s'ils existent déjà.
    const p = await s.setJSON(`idx/pseudo/${lower(pseudo)}`, { id }, { onlyIfNew: true });
    if (p && p.modified === false) fail(409, 'pseudo_taken');
    if (email) {
      const e = await s.setJSON(`idx/email/${email}`, { id }, { onlyIfNew: true });
      if (e && e.modified === false) { await s.delete(`idx/pseudo/${lower(pseudo)}`); fail(409, 'email_taken'); }
    }
    let code;
    for (let i = 0; i < 8; i++) {
      code = randomCode();
      const c = await s.setJSON(`idx/code/${code}`, { id }, { onlyIfNew: true });
      if (!c || c.modified !== false) break;
    }
    const { salt, hash } = await hashPassword(password);
    const user = {
      id, pseudo, email: email || null, salt, hash, code,
      avatar: AVATARS.includes(b.avatar) ? b.avatar : AVATARS[0],
      minor, consent, createdAt: Date.now(),
    };
    await s.setJSON(`user/${id}`, user);
    let data = null;
    if (b.data && typeof b.data === 'object' && JSON.stringify(b.data).length < MAX_DATA_BYTES) {
      data = { ...b.data, updatedAt: Date.now() };
      await s.setJSON(`data/${id}`, data);
    }
    await s.setJSON(`pub/${id}`, buildPub(user, data));
    const token = await newSession(s, id);
    return json({ token, user: publicUser(user), data });
  },

  'POST /login': async (req, s) => {
    const b = await body(req);
    const login = lower(b.login);
    const password = String(b.password || '');
    if (!login || !password) fail(400, 'missing');
    const failKey = `fail/${login.replace(/[^\p{L}\p{N}@._-]/gu, '')}`;
    const f = (await s.get(failKey, { type: 'json' })) || { n: 0, at: 0 };
    if (f.n >= 8 && Date.now() - f.at < 10 * 60_000) fail(429, 'too_many');
    const idx = await s.get(`idx/${login.includes('@') ? 'email' : 'pseudo'}/${login}`, { type: 'json' });
    const user = idx && (await s.get(`user/${idx.id}`, { type: 'json' }));
    if (!user || !(await verifyPassword(password, user))) {
      await s.setJSON(failKey, { n: Date.now() - f.at > 10 * 60_000 ? 1 : f.n + 1, at: Date.now() });
      fail(401, 'bad_credentials');
    }
    if (f.n) await s.delete(failKey);
    const token = await newSession(s, user.id);
    const data = await s.get(`data/${user.id}`, { type: 'json' });
    await touch(s, user, true);
    return json({ token, user: publicUser(user), data });
  },

  'POST /logout': async (req, s) => {
    const { token } = await auth(req, s);
    await s.delete(`sess/${token}`);
    return json({ ok: true });
  },

  'GET /me': async (req, s) => {
    const { user } = await auth(req, s);
    const data = await s.get(`data/${user.id}`, { type: 'json' });
    await touch(s, user, true);
    return json({ user: publicUser(user), data });
  },

  'PUT /profile': async (req, s) => {
    const { user } = await auth(req, s);
    const b = await body(req);
    if (b.avatar && AVATARS.includes(b.avatar)) user.avatar = b.avatar;
    if (typeof b.consent === 'boolean' && user.minor) user.consent = b.consent;
    if (b.password) {
      if (!b.oldPassword || !(await verifyPassword(String(b.oldPassword), user))) fail(401, 'bad_credentials');
      if (String(b.password).length < 6) fail(400, 'password_short');
      Object.assign(user, await hashPassword(String(b.password)));
    }
    await s.setJSON(`user/${user.id}`, user);
    await touch(s, user, true);
    return json({ user: publicUser(user) });
  },

  'PUT /data': async (req, s) => {
    const { user } = await auth(req, s);
    const text = await req.text();
    if (text.length > MAX_DATA_BYTES) fail(413, 'too_large');
    let b;
    try { b = JSON.parse(text); } catch { fail(400, 'bad_json'); }
    if (!b || typeof b.data !== 'object') fail(400, 'bad_json');
    const data = { ...b.data, updatedAt: Number(b.data.updatedAt) || Date.now() };
    await s.setJSON(`data/${user.id}`, data);
    const prev = (await s.get(`pub/${user.id}`, { type: 'json' })) || {};
    await s.setJSON(`pub/${user.id}`, { ...buildPub(user, data, prev), lastSeen: Date.now() });
    return json({ ok: true, updatedAt: data.updatedAt });
  },

  'DELETE /account': async (req, s) => {
    const { user, token } = await auth(req, s);
    const b = await body(req);
    if (!(await verifyPassword(String(b.password || ''), user))) fail(401, 'bad_credentials');
    const social = await getSocial(s, user.id);
    for (const fid of Object.keys(social.friends)) {
      const other = await getSocial(s, fid);
      delete other.friends[user.id];
      await s.setJSON(`social/${fid}`, other);
    }
    const keys = [
      `user/${user.id}`, `data/${user.id}`, `pub/${user.id}`, `social/${user.id}`, `sess/${token}`,
      `idx/pseudo/${lower(user.pseudo)}`, `idx/code/${user.code}`,
      ...(user.email ? [`idx/email/${user.email}`] : []),
      ...(await listKeys(s, `req/${user.id}/`)), ...(await listKeys(s, `inv/${user.id}/`)), ...(await listKeys(s, `invres/${user.id}/`)),
    ];
    await Promise.all(keys.map((k) => s.delete(k)));
    return json({ ok: true });
  },

  /** Battement de cœur : statut en ligne + amis + demandes + invitations. */
  'GET /poll': async (req, s) => {
    const { user } = await auth(req, s);
    await touch(s, user);
    if (!socialOk(user)) return json({ social: false, friends: [], requests: [], invites: [], responses: [] });
    const social = await getSocial(s, user.id);
    const friends = (await Promise.all(Object.keys(social.friends).map((id) => friendView(s, id)))).filter(Boolean);

    const reqKeys = await listKeys(s, `req/${user.id}/`);
    const requests = (await Promise.all(reqKeys.map((k) => s.get(k, { type: 'json' })))).filter(Boolean);

    const now = Date.now();
    const invites = [];
    for (const k of await listKeys(s, `inv/${user.id}/`)) {
      const inv = await s.get(k, { type: 'json' });
      if (!inv || inv.expires < now) await s.delete(k);
      else if (!social.blocked[inv.from.id]) invites.push(inv);
    }
    const responses = [];
    for (const k of await listKeys(s, `invres/${user.id}/`)) {
      const r = await s.get(k, { type: 'json' });
      if (r) responses.push(r);
      await s.delete(k);
    }
    return json({ social: true, friends, requests, invites, responses, now });
  },

  'POST /friends/request': async (req, s) => {
    const { user } = await auth(req, s);
    if (!socialOk(user)) fail(403, 'social_disabled');
    const b = await body(req);
    const target = String(b.target || '').trim();
    const code = target.toUpperCase().replace(/[^A-Z0-9]/g, '');
    let idx = null;
    let byPseudo = false;
    if (/^[A-Z0-9]{6}$/.test(code)) idx = await s.get(`idx/code/${code}`, { type: 'json' });
    if (!idx) { idx = await s.get(`idx/pseudo/${lower(target)}`, { type: 'json' }); byPseudo = true; }
    if (!idx || idx.id === user.id) fail(404, 'not_found');
    const other = await s.get(`user/${idx.id}`, { type: 'json' });
    // Les profils des moins de 15 ans ne sont pas trouvables par pseudo.
    if (!other || (byPseudo && other.minor) || !socialOk(other)) fail(404, 'not_found');
    const mine = await getSocial(s, user.id);
    const theirs = await getSocial(s, other.id);
    if (mine.friends[other.id]) return json({ status: 'already' });
    if (theirs.blocked[user.id]) return json({ status: 'sent' }); // silencieux
    // Demande croisée : acceptation immédiate.
    if (await s.get(`req/${user.id}/${other.id}`, { type: 'json' })) {
      mine.friends[other.id] = Date.now();
      theirs.friends[user.id] = Date.now();
      await Promise.all([s.setJSON(`social/${user.id}`, mine), s.setJSON(`social/${other.id}`, theirs), s.delete(`req/${user.id}/${other.id}`)]);
      return json({ status: 'friends' });
    }
    await s.setJSON(`req/${other.id}/${user.id}`, { from: { id: user.id, pseudo: user.pseudo, avatar: user.avatar }, at: Date.now() });
    return json({ status: 'sent' });
  },

  'POST /friends/respond': async (req, s) => {
    const { user } = await auth(req, s);
    const b = await body(req);
    const fromId = String(b.from || '');
    const r = await s.get(`req/${user.id}/${fromId}`, { type: 'json' });
    if (!r) fail(404, 'not_found');
    await s.delete(`req/${user.id}/${fromId}`);
    if (b.accept) {
      const mine = await getSocial(s, user.id);
      const theirs = await getSocial(s, fromId);
      mine.friends[fromId] = Date.now();
      theirs.friends[user.id] = Date.now();
      await Promise.all([s.setJSON(`social/${user.id}`, mine), s.setJSON(`social/${fromId}`, theirs)]);
    }
    return json({ ok: true });
  },

  'POST /friends/remove': async (req, s) => {
    const { user } = await auth(req, s);
    const b = await body(req);
    const id = String(b.id || '');
    const mine = await getSocial(s, user.id);
    const theirs = await getSocial(s, id);
    delete mine.friends[id];
    delete theirs.friends[user.id];
    if (b.block) mine.blocked[id] = Date.now();
    await Promise.all([s.setJSON(`social/${user.id}`, mine), s.setJSON(`social/${id}`, theirs), s.delete(`req/${user.id}/${id}`)]);
    return json({ ok: true });
  },

  'POST /invite': async (req, s) => {
    const { user } = await auth(req, s);
    if (!socialOk(user)) fail(403, 'social_disabled');
    const b = await body(req);
    const to = String(b.to || '');
    const mine = await getSocial(s, user.id);
    if (!mine.friends[to]) fail(403, 'not_friend');
    const room = String(b.room || '').toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(room)) fail(400, 'bad_room');
    const pub = await s.get(`pub/${user.id}`, { type: 'json' });
    await s.setJSON(`inv/${to}/${user.id}`, {
      from: { id: user.id, pseudo: user.pseudo, avatar: user.avatar, elo: pub?.elo ?? 1000 },
      room, settings: b.settings || null, at: Date.now(), expires: Date.now() + INVITE_MS,
    });
    return json({ ok: true, expires: Date.now() + INVITE_MS });
  },

  'POST /invite/respond': async (req, s) => {
    const { user } = await auth(req, s);
    const b = await body(req);
    const from = String(b.from || '');
    await s.delete(`inv/${user.id}/${from}`);
    if (!b.accept) await s.setJSON(`invres/${from}/${user.id}`, { from: { id: user.id, pseudo: user.pseudo }, accepted: false, at: Date.now() });
    return json({ ok: true });
  },

  'POST /invite/cancel': async (req, s) => {
    const { user } = await auth(req, s);
    const b = await body(req);
    await s.delete(`inv/${String(b.to || '')}/${user.id}`);
    return json({ ok: true });
  },

  'GET /health': async () => json({ ok: true, service: '1v1maths' }),
};

export default async (req) => {
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/api/, '').replace(/\/+$/, '') || '/';
  const handler = routes[`${req.method} ${path}`];
  if (!handler) return json({ error: 'not_found' }, 404);
  try {
    return await handler(req, store());
  } catch (err) {
    if (err instanceof HttpError) return json({ error: err.code }, err.status);
    console.error(err);
    return json({ error: 'server' }, 500);
  }
};

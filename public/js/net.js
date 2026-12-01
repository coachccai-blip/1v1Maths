// Duel en temps réel en pair-à-pair (WebRTC via PeerJS).
// Les Netlify Functions ne gardent pas de connexion ouverte (pas de WebSocket) :
// la mise en relation passe par le serveur de signalisation public de PeerJS,
// puis les échanges de la partie se font directement entre les deux appareils
// (latence typique bien inférieure à 300 ms). Comptes, amis, invitations et
// statistiques passent, eux, par l'API Netlify (Functions + Blobs).

const PREFIX = 'calcmental1v1-fr-';
const CONNECT_TIMEOUT = 9000;
export const LOST_AFTER_MS = 10000; // déconnexion > 10 s = forfait
const HEARTBEAT_MS = 1000;

let peerLib = null;
function loadPeerJS() {
  if (window.Peer) return Promise.resolve(window.Peer);
  peerLib ||= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = new URL('./vendor/peerjs.min.js', import.meta.url).href;
    s.onload = () => (window.Peer ? resolve(window.Peer) : reject(new Error('peerjs')));
    s.onerror = () => { peerLib = null; reject(new Error('peerjs')); };
    document.head.appendChild(s);
  });
  return peerLib;
}

// Serveur de signalisation : celui de PeerJS par défaut. Pour auto-héberger le
// vôtre, définir window.PEER_SERVER = { host, port, path, secure } avant le chargement.
const peerOptions = {
  debug: 0,
  config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:global.stun.twilio.com:3478' }] },
  ...(globalThis.PEER_SERVER || {}),
};

/** Crée un Peer et attend qu'il soit enregistré sur le serveur de signalisation. */
async function openPeer(id) {
  const Peer = await loadPeerJS();
  return new Promise((resolve, reject) => {
    const p = id ? new Peer(id, peerOptions) : new Peer(peerOptions);
    const timer = setTimeout(() => { p.destroy(); reject(new Error('timeout')); }, CONNECT_TIMEOUT);
    p.once('open', () => { clearTimeout(timer); resolve(p); });
    p.once('error', (err) => { clearTimeout(timer); p.destroy(); reject(err); });
  });
}

/* ---------- Connexion enrichie : messages typés + battement de cœur ---------- */

export class Link {
  constructor(conn) {
    this.conn = conn;
    this.handlers = {};
    this.lastSeen = Date.now();
    this.closed = false;
    this.lostFired = false;
    conn.on('data', (msg) => {
      this.lastSeen = Date.now();
      if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;
      if (msg.type === 'hb') return;
      (this.handlers[msg.type] || []).forEach((fn) => fn(msg));
      (this.handlers['*'] || []).forEach((fn) => fn(msg));
    });
    conn.on('close', () => this._closed());
    conn.on('error', () => this._closed());
    this.hb = setInterval(() => {
      this.send({ type: 'hb' });
      if (!this.lostFired && Date.now() - this.lastSeen > LOST_AFTER_MS) this._lost();
    }, HEARTBEAT_MS);
  }
  on(type, fn) { (this.handlers[type] ||= []).push(fn); return () => this.off(type, fn); }
  off(type, fn) { this.handlers[type] = (this.handlers[type] || []).filter((f) => f !== fn); }
  send(msg) { if (!this.closed && this.conn.open) { try { this.conn.send(msg); } catch { /* ignoré */ } } }
  /** Délai écoulé depuis le dernier message reçu. */
  silence() { return Date.now() - this.lastSeen; }
  _closed() {
    if (this.closed) return;
    this.closed = true;
    (this.handlers.close || []).forEach((fn) => fn());
    // Une coupure franche laisse quand même 10 s avant le forfait (géré par l'écran).
    setTimeout(() => this._lost(), Math.max(0, LOST_AFTER_MS - this.silence()));
  }
  _lost() {
    if (this.lostFired) return;
    this.lostFired = true;
    clearInterval(this.hb);
    (this.handlers.lost || []).forEach((fn) => fn());
  }
  close() {
    this.lostFired = true;
    clearInterval(this.hb);
    this.closed = true;
    try { this.conn.close(); } catch { /* ignoré */ }
  }
}

function waitOpen(peer, conn) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { cleanup(); try { conn.close(); } catch { /* */ } reject(new Error('unavailable')); }, CONNECT_TIMEOUT);
    const onErr = (err) => {
      if (err && err.type === 'peer-unavailable' && String(err.message).includes(conn.peer)) {
        cleanup(); reject(new Error('unavailable'));
      }
    };
    const cleanup = () => { clearTimeout(timer); peer.off('error', onErr); };
    peer.on('error', onErr);
    conn.once('open', () => { cleanup(); resolve(conn); });
    conn.once('error', () => { cleanup(); reject(new Error('unavailable')); });
  });
}

async function anyPeer() {
  return { peer: await openPeer(null), temp: true };
}

/* ---------- Salons par code ---------- */

/** Héberge un salon : renvoie un objet qui notifie l'arrivée de l'invité. */
export async function hostRoom(code) {
  const peer = await openPeer(PREFIX + 'r-' + code);
  const room = {
    code,
    peer,
    link: null,
    onGuest: null,
    close() { if (room.link) room.link.close(); peer.destroy(); },
  };
  peer.on('connection', (conn) => {
    conn.on('open', () => {
      if (room.link && !room.link.lostFired) {
        conn.send({ type: 'full' });
        setTimeout(() => conn.close(), 500);
        return;
      }
      room.link = new Link(conn);
      if (room.onGuest) room.onGuest(room.link);
    });
  });
  peer.on('disconnected', () => { if (!peer.destroyed) setTimeout(() => { try { peer.reconnect(); } catch { /* */ } }, 1500); });
  peer.on('error', () => { /* ignoré */ });
  return room;
}

/** Rejoint un salon par son code. */
export async function joinRoom(code) {
  const { peer, temp } = await anyPeer();
  try {
    const conn = peer.connect(PREFIX + 'r-' + code, { reliable: true });
    await waitOpen(peer, conn);
    const link = new Link(conn);
    const off = link.on('full', () => { off(); link.close(); });
    return { code, link, close() { link.close(); if (temp) peer.destroy(); } };
  } catch (e) {
    if (temp) peer.destroy();
    throw e;
  }
}

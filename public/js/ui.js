// Petits utilitaires d'interface : rendu, délégation d'événements, modales, sons.
import { data } from './store.js';
import { t } from './i18n.js';

export const app = () => document.getElementById('app');
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

let handlers = {};
let cleanup = null;

/** Affiche un écran. `acts` associe des noms data-act à des fonctions. */
export function render(html, acts = {}, onLeave = null, { keepScroll = false } = {}) {
  if (cleanup) { try { cleanup(); } catch (e) { console.error(e); } }
  cleanup = onLeave;
  handlers = acts;
  const root = app();
  const y = window.scrollY;
  root.innerHTML = html;
  if (keepScroll) { window.scrollTo(0, y); return root; }
  window.scrollTo(0, 0);
  const h = root.querySelector('h1, h2');
  if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
  return root;
}

export function setLeave(fn) { cleanup = fn; }

export function installDelegation() {
  const root = app();
  root.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled || !root.contains(el)) return;
    const fn = handlers[el.dataset.act];
    if (fn) { e.preventDefault(); fn(el, e); }
  });
  root.addEventListener('change', (e) => {
    const el = e.target.closest('[data-change]');
    if (!el) return;
    const fn = handlers[el.dataset.change];
    if (fn) fn(el, e);
  });
}

export function toast(msg, ms = 2600) {
  const box = document.getElementById('toasts');
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => el.classList.add('out'), ms);
  setTimeout(() => el.remove(), ms + 400);
}

/**
 * Modale simple. Renvoie une promesse résolue avec la valeur du bouton choisi
 * (ou null si fermée). `onMount(dialog, close)` permet d'animer le contenu.
 */
export function modal({ title, body = '', actions = [{ label: t('common.ok'), value: true, primary: true }], onMount, dismissable = true }) {
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'modal-backdrop';
    wrap.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <h2 id="modal-title">${esc(title)}</h2>
        <div class="modal-body">${body}</div>
        <div class="modal-actions">
          ${actions.map((a, i) => `<button class="btn ${a.primary ? 'primary' : a.danger ? 'danger' : 'ghost'}" data-i="${i}">${esc(a.label)}</button>`).join('')}
        </div>
      </div>`;
    let done = false;
    const close = (v) => {
      if (done) return;
      done = true;
      wrap.remove();
      document.removeEventListener('keydown', onKey, true);
      resolve(v);
    };
    const onKey = (e) => { if (e.key === 'Escape' && dismissable) { e.stopPropagation(); close(null); } };
    wrap.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-i]');
      if (b) close(actions[+b.dataset.i].value);
      else if (e.target === wrap && dismissable) close(null);
    });
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(wrap);
    const first = wrap.querySelector('.btn.primary') || wrap.querySelector('button');
    if (first) first.focus();
    if (onMount) onMount(wrap.querySelector('.modal'), close);
  });
}

export const confirmModal = (title, body, okLabel = t('common.yes'), danger = false) =>
  modal({ title, body: `<p>${esc(body)}</p>`, actions: [{ label: t('common.cancel'), value: false }, { label: okLabel, value: true, primary: !danger, danger }] });

/* ---------- Sons et vibrations (désactivables) ---------- */

let audioCtx = null;
function beep(freq, dur = 0.09, type = 'sine', gain = 0.06) {
  if (!data.settings.sound) return;
  try {
    audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.value = gain;
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
    o.connect(g).connect(audioCtx.destination);
    o.start();
    o.stop(audioCtx.currentTime + dur);
  } catch { /* audio indisponible */ }
}

function vibrate(p) {
  if (data.settings.vibration && navigator.vibrate) navigator.vibrate(p);
}

export const fx = {
  good() { beep(880, 0.08); setTimeout(() => beep(1320, 0.08), 70); },
  bad() { beep(180, 0.2, 'square', 0.04); vibrate([80, 40, 80]); },
  tick() { beep(600, 0.07); },
  go() { beep(1000, 0.15); vibrate(30); },
  win() { [660, 880, 1100, 1320].forEach((f, i) => setTimeout(() => beep(f, 0.12), i * 110)); vibrate([40, 60, 40]); },
  lose() { [440, 330, 220].forEach((f, i) => setTimeout(() => beep(f, 0.15, 'triangle'), i * 140)); },
  notify() { beep(990, 0.1); setTimeout(() => beep(990, 0.1), 180); vibrate([100, 50, 100]); },
};

/* ---------- Formatage ---------- */

/** Calcul en HTML : les signes (÷ × − +) dans une police où ils sont bien distincts. */
export const mathHtml = (text) => esc(text).replace(/[÷×−+=]/g, (c) => `<span class="opsym">${c}</span>`);

export const fmtPct = (x) => (x == null ? '—' : `${Math.round(x * 100)} %`);
export const fmtSec = (ms, digits = 1) => (ms == null ? '—' : `${(ms / 1000).toFixed(digits).replace('.', ',')} s`);
export const fmtClock = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** Mini graphique (sparkline SVG) pour l'évolution de la vitesse. */
export function sparkline(values, { w = 140, h = 36 } = {}) {
  const pts = values.map((v, i) => [i, v]).filter(([, v]) => v != null);
  if (pts.length < 2) return `<span class="muted small">${esc(t('stats.notEnough'))}</span>`;
  const max = Math.max(...pts.map((p) => p[1]));
  const min = Math.min(...pts.map((p) => p[1]));
  const n = values.length - 1 || 1;
  const x = (i) => (i / n) * (w - 4) + 2;
  const y = (v) => (max === min ? h / 2 : 2 + ((v - min) / (max - min)) * (h - 4)); // plus bas = plus rapide
  const d = pts.map(([i, v], k) => `${k ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const last = pts[pts.length - 1];
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(t('stats.sparkLabel'))}">
    <path d="${d}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="${x(last[0])}" cy="${y(last[1])}" r="3" fill="currentColor"/></svg>`;
}

export async function shareLink(url, text) {
  if (navigator.share) {
    try { await navigator.share({ title: t('app.name'), text, url }); return true; } catch { /* annulé */ }
  }
  try {
    await navigator.clipboard.writeText(url);
    toast(t('common.linkCopied'));
    return true;
  } catch {
    await modal({ title: t('common.shareTitle'), body: `<input class="input" readonly value="${esc(url)}" onfocus="this.select()">` });
    return false;
  }
}

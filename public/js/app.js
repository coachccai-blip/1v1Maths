// Point d'entrée : démarrage, connexion, liens profonds, barre d'onglets, mode hors ligne.
import { data } from './store.js';
import { installDelegation, toast, confirmModal } from './ui.js';
import { t, applyStaticTexts } from './i18n.js';
import { go, currentScreen } from './router.js';
import { applySettings, openAsyncChallenge } from './screens.js';
import { openLobby, watchInvites, addFriend } from './social.js';
import * as api from './api.js';
import { normalizeCode, isValidCode, socialAllowed } from './store.js';

let pendingLink = null;

function readHash() {
  const h = location.hash.replace(/^#/, '');
  if (!h) return null;
  const [k, v] = h.split('=');
  history.replaceState(null, '', location.pathname + location.search);
  if (!v) return null;
  return { k, v };
}

async function handleLink(link) {
  if (!link) return false;
  if (link.k === 'defi') { openAsyncChallenge(link.v); return true; }
  if (!socialAllowed()) { toast(t('friends.minorLocked')); return false; }
  const code = normalizeCode(link.v);
  if (!isValidCode(code)) return false;
  if (link.k === 'salon') { openLobby({ role: 'guest', code }); return true; }
  if (link.k === 'ami' && code !== data.profile?.friendCode) {
    if (await confirmModal(t('friends.add'), t('friends.addFromLink', { code }), t('common.add'))) await addFriend(code);
  }
  return false;
}

function startSession() {
  api.syncProfileIntoData();
  api.startPolling(15000);
  api.refreshMe().catch((e) => { if (e.code !== 'auth') { /* hors ligne : on continue avec les données locales */ } });
}

async function boot() {
  applyStaticTexts();
  applySettings();
  installDelegation();
  api.onAuthLostDo(() => {
    api.stopPolling();
    go('auth', 'login', t('auth.expired'));
  });

  document.getElementById('tabbar').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tab]');
    if (b) go(b.dataset.tab);
  });

  window.addEventListener('app:login', () => {
    startSession();
    if (pendingLink) { const l = pendingLink; pendingLink = null; setTimeout(() => handleLink(l), 300); }
  });
  window.addEventListener('app:logout', () => {
    api.stopPolling();
    go('auth', 'login');
  });
  window.addEventListener('hashchange', () => {
    const l = readHash();
    if (!l) return;
    if (api.isLoggedIn()) handleLink(l); else pendingLink = l;
  });
  const updateOnline = () => document.body.classList.toggle('offline', !navigator.onLine);
  window.addEventListener('online', () => { updateOnline(); toast(t('common.backOnline')); });
  window.addEventListener('offline', () => { updateOnline(); toast(t('common.offline')); });
  updateOnline();

  watchInvites();
  api.onSocial((s) => {
    const n = s.requests.length + s.invites.length;
    const badge = document.getElementById('friends-badge');
    badge.textContent = n ? String(n) : '';
    badge.hidden = !n;
    if (currentScreen() === 'home' && s.invites.length) {
      const banner = document.querySelector('.banner.invite');
      if (!banner) go('home');
    }
  });

  const link = readHash();
  if (api.isLoggedIn()) {
    startSession();
    if (!(await handleLink(link))) go('home');
  } else {
    pendingLink = link;
    go('auth', link && link.k !== 'defi' ? 'signup' : 'signup');
  }
  document.body.classList.remove('booting');

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

boot();

// Amis, classements, salons par code, invitations et duel temps réel.
import { data, save, displayName, avatar, socialAllowed, playerLevel, normalizeCode, isValidCode, randomCode, weekKey, dateKey } from './store.js';
import { createSeries, randomSeed } from './questions.js';
import { FORMATS } from './game.js';
import { render, esc, toast, modal, confirmModal, fx, shareLink, fmtSec, $ } from './ui.js';
import { t } from './i18n.js';
import { register, go, back, replace, currentScreen } from './router.js';
import { opsChips, levelSeg, segmented, readOps, readRadio, opsLabel, formatLabel, avatarBadge, topBar } from './components.js';
import { runGame, startAsyncCreate } from './screens.js';
import * as api from './api.js';
import { hostRoom, joinRoom } from './net.js';

const myPublic = () => ({ id: data.profile?.id, name: displayName(), avatar: avatar(), elo: Math.round(data.elo), level: playerLevel().level });

/* ======================================================================
   Écran Amis
   ====================================================================== */

let friendsTab = 'friends';

register('friends', () => {
  if (!socialAllowed()) {
    render(`
      <section class="screen center-screen">
        ${topBar(t('friends.title'), { back: false })}
        <div class="big-emoji" aria-hidden="true">🔒</div>
        <p class="lead">${esc(t('friends.minorLocked'))}</p>
        <button class="btn primary" data-act="profile">${esc(t('nav.profile'))}</button>
      </section>`, { profile: () => go('profile') });
    return;
  }
  api.setPollRate(4000);
  let lastSig = '';
  let first = true;
  const draw = (force = false) => {
    if (currentScreen() !== 'friends') return;
    const sig = JSON.stringify([api.social.friends, api.social.requests, api.social.error, friendsTab, navigator.onLine]);
    if (!force && sig === lastSig) return;
    lastSig = sig;
    const s = api.social;
    const code = data.profile?.friendCode || '';
    const offline = !navigator.onLine;
    const friendsList = s.friends.length ? `<ul class="friend-list">${s.friends.map((f) => {
      const h = data.h2h?.[f.id];
      return `<li class="friend ${f.online ? 'online' : ''}">
        <span class="f-avatar">${avatarBadge(f.avatar)}<i class="dot" aria-label="${esc(f.online ? t('friends.online') : t('friends.offline'))}"></i></span>
        <span class="f-info"><b>${esc(f.pseudo)}</b><small>${esc(t('friends.line', { elo: f.elo, lv: f.level }))}${h ? ` · ${esc(t('friends.h2h', { w: h.w, l: h.l }))}` : ''}</small></span>
        <button class="btn small ${f.online ? 'gold' : 'ghost'}" data-act="challenge" data-id="${esc(f.id)}" ${f.online ? '' : 'disabled'}>${esc(t('friends.challenge'))}</button>
        <button class="icon-btn small" data-act="menu" data-id="${esc(f.id)}" aria-label="${esc(t('friends.options', { name: f.pseudo }))}">⋯</button>
      </li>`;
    }).join('')}</ul>` : `<p class="muted center">${esc(t('friends.empty'))}</p>`;

    const requests = s.requests.length ? `<div class="card highlight">
        <h2 class="card-title">${esc(t('friends.requests'))}</h2>
        <ul class="friend-list">${s.requests.map((r) => `<li class="friend">
          ${avatarBadge(r.from.avatar)}<span class="f-info"><b>${esc(r.from.pseudo)}</b><small>${esc(t('friends.wantsToAdd'))}</small></span>
          <button class="btn small primary" data-act="accept" data-id="${esc(r.from.id)}">${esc(t('common.accept'))}</button>
          <button class="icon-btn small" data-act="decline" data-id="${esc(r.from.id)}" aria-label="${esc(t('common.decline'))}">✕</button>
        </li>`).join('')}</ul></div>` : '';

    const wk = weekKey();
    const rowsElo = [{ ...myPublic(), pseudo: displayName(), me: true }, ...s.friends].sort((a, b) => b.elo - a.elo);
    const rowsWeek = [{ pseudo: displayName(), avatar: avatar(), weekDelta: data.eloWeek.week === wk ? Math.round(data.eloWeek.delta) : 0, me: true },
      ...s.friends.map((f) => ({ ...f, weekDelta: f.week === wk ? f.weekDelta : 0 }))].sort((a, b) => b.weekDelta - a.weekDelta);
    const today = dateKey();
    const myDaily = data.dailyChallenge[today];
    const rowsDaily = [...(myDaily ? [{ pseudo: displayName(), avatar: avatar(), ...myDaily, me: true }] : []),
      ...s.friends.filter((f) => f.daily?.date === today).map((f) => ({ ...f, ...f.daily }))].sort((a, b) => b.correct - a.correct || a.ms - b.ms);
    const board = (rows, val) => `<ol class="board">${rows.map((r, i) => `<li class="${r.me ? 'me' : ''}"><span class="rank">${i + 1}</span>${avatarBadge(r.avatar)}<span class="b-name">${esc(r.pseudo)}</span><span class="b-val">${val(r)}</span></li>`).join('')}</ol>`;
    const boards = {
      elo: board(rowsElo, (r) => r.elo),
      week: board(rowsWeek, (r) => `${r.weekDelta >= 0 ? '+' : ''}${r.weekDelta}`),
      daily: rowsDaily.length ? board(rowsDaily, (r) => `${r.correct}/20 · ${fmtSec(r.ms)}`) : `<p class="muted">${esc(t('daily.noneYet'))}</p>`,
    };

    render(`
      <section class="screen">
        ${topBar(t('friends.title'), { back: false })}
        ${offline || s.error ? `<p class="notice">${esc(offline ? t('friends.offlineNotice') : t('error.' + s.error, {}, t('error.server')))}</p>` : ''}
        <div class="quick-row">
          <button class="quick gold" data-act="create">➕<span>${esc(t('friends.createRoom'))}</span></button>
          <button class="quick blue" data-act="join">🔑<span>${esc(t('friends.joinRoom'))}</span></button>
          <button class="quick" data-act="async">⏳<span>${esc(t('friends.async'))}</span></button>
        </div>
        ${requests}
        <div class="tabs" role="tablist">
          ${['friends', 'board'].map((k) => `<button role="tab" class="tab ${friendsTab === k ? 'on' : ''}" aria-selected="${friendsTab === k}" data-act="tab" data-k="${k}">${esc(t('friends.tab.' + k))}</button>`).join('')}
        </div>
        ${friendsTab === 'friends' ? `
          <div class="card">${friendsList}</div>
          <div class="card">
            <h2 class="card-title">${esc(t('friends.add'))}</h2>
            <form class="inline-form" id="add-form">
              <input class="input" name="target" placeholder="${esc(t('friends.addPh'))}" autocomplete="off" autocapitalize="off" required>
              <button class="btn primary" type="submit">${esc(t('common.add'))}</button>
            </form>
            <div class="my-code">
              <span>${esc(t('friends.myCode'))}</span><b class="code">${esc(code)}</b>
              <button class="btn small ghost" data-act="shareCode">📤 ${esc(t('common.share'))}</button>
            </div>
          </div>` : `
          <div class="card">
            <h2 class="card-title">${esc(t('friends.board.elo'))}</h2>${boards.elo}
          </div>
          <div class="card">
            <h2 class="card-title">${esc(t('friends.board.week'))}</h2><p class="muted small">${esc(t('friends.board.weekNote'))}</p>${boards.week}
          </div>
          <div class="card">
            <h2 class="card-title">${esc(t('friends.board.daily'))}</h2>${boards.daily}
          </div>`}
      </section>`, {
      tab: (b) => { friendsTab = b.dataset.k; draw(); },
      create: () => openLobby({ role: 'host' }),
      join: () => askJoin(),
      async: () => startAsyncCreate(),
      challenge: (b) => {
        const f = api.social.friends.find((x) => x.id === b.dataset.id);
        if (f) openLobby({ role: 'host', inviteTo: f });
      },
      menu: (b) => friendMenu(b.dataset.id),
      accept: async (b) => { await act(() => api.respondRequest(b.dataset.id, true), t('friends.accepted')); },
      decline: async (b) => { await act(() => api.respondRequest(b.dataset.id, false)); },
      shareCode: () => shareLink(`${location.origin}${location.pathname}#ami=${code}`, t('friends.shareText', { code })),
    }, null, { keepScroll: !first });
    first = false;
    const form = $('#add-form');
    if (form) form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const target = new FormData(form).get('target');
      form.querySelector('input').value = '';
      document.activeElement?.blur();
      await addFriend(String(target || '').trim());
    });
  };
  const off = api.onSocial(() => {
    // Ne pas redessiner pendant une saisie.
    const typing = document.activeElement?.matches?.('#add-form input');
    if (typing && document.activeElement.value) return;
    draw();
  });
  draw(true);
  api.poll();
  window.addEventListener('app:screen-leave', function h() { off(); api.setPollRate(15000); window.removeEventListener('app:screen-leave', h); }, { once: true });
});

async function act(fn, okMsg) {
  try {
    await fn();
    if (okMsg) toast(okMsg);
  } catch (e) {
    toast(t('error.' + e.code, {}, t('error.server')));
  }
  await api.poll();
}

export async function addFriend(target) {
  if (!target) return;
  try {
    const r = await api.friendRequest(target);
    toast(t('friends.req.' + r.status));
  } catch (e) {
    toast(t('error.' + e.code, {}, t('error.server')));
  }
  api.poll();
}

async function friendMenu(id) {
  const f = api.social.friends.find((x) => x.id === id);
  if (!f) return;
  const choice = await modal({
    title: f.pseudo,
    body: `<p class="muted">${esc(t('friends.line', { elo: f.elo, lv: f.level }))}</p>`,
    actions: [
      { label: t('common.cancel'), value: null },
      { label: t('friends.remove'), value: 'remove' },
      { label: t('friends.block'), value: 'block', danger: true },
    ],
  });
  if (!choice) return;
  if (!(await confirmModal(t('friends.' + choice), t('friends.' + choice + 'Confirm', { name: f.pseudo }), t('common.yes'), true))) return;
  await act(() => api.removeFriend(id, choice === 'block'), t('common.done'));
}

async function askJoin(prefill = '') {
  let code = prefill;
  const ok = await modal({
    title: t('friends.joinRoom'),
    body: `<label class="field"><span>${esc(t('lobby.enterCode'))}</span>
      <input class="input code-input" id="join-code" maxlength="6" autocomplete="off" autocapitalize="characters" inputmode="text" value="${esc(prefill)}" placeholder="ABC123"></label>`,
    actions: [{ label: t('common.cancel'), value: false }, { label: t('lobby.join'), value: true, primary: true }],
    onMount: (m, close) => {
      const inp = m.querySelector('#join-code');
      inp.focus();
      inp.addEventListener('input', () => { inp.value = normalizeCode(inp.value); code = inp.value; });
      inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') close(true); });
    },
  });
  if (!ok) return;
  code = normalizeCode(code);
  if (!isValidCode(code)) { toast(t('lobby.badCode')); return; }
  openLobby({ role: 'guest', code });
}
export { askJoin };

/* ======================================================================
   Invitations reçues (affichées où que l'on soit, sauf en partie)
   ====================================================================== */

const seenInvites = new Set();
let inviteOpen = false;
export function watchInvites() {
  api.onSocial(async (s) => {
    for (const r of s.responses || []) if (!r.accepted) toast(t('lobby.declined', { name: r.from.pseudo }));
    if (inviteOpen || ['game', 'lobby'].includes(currentScreen())) return;
    const inv = s.invites.find((i) => !seenInvites.has(i.from.id + i.room) && i.expires > Date.now());
    if (!inv) return;
    seenInvites.add(inv.from.id + inv.room);
    inviteOpen = true;
    fx.notify();
    let timer;
    const accepted = await modal({
      title: t('invite.title', { name: inv.from.pseudo }),
      body: `<div class="vs-hero small">${avatarBadge(inv.from.avatar, 'lg')}<span class="vs">VS</span>${avatarBadge(avatar(), 'lg')}</div>
        <p class="center">${esc(inv.settings ? `${opsLabel(inv.settings.ops)} · ${t('setup.levelN', { n: inv.settings.level })} · ${formatLabel(fmtFromSettings(inv.settings))}` : '')}</p>
        <p class="center muted" id="inv-left"></p>`,
      actions: [{ label: t('common.decline'), value: false }, { label: t('common.accept'), value: true, primary: true }],
      onMount: (m, close) => {
        const upd = () => {
          const left = Math.ceil((inv.expires - Date.now()) / 1000);
          if (left <= 0) { close(null); return; }
          m.querySelector('#inv-left').textContent = t('invite.expires', { s: left });
        };
        upd();
        timer = setInterval(upd, 500);
      },
    });
    clearInterval(timer);
    inviteOpen = false;
    try { await api.respondInvite(inv.from.id, !!accepted); } catch { /* ignoré */ }
    if (accepted) openLobby({ role: 'guest', code: inv.room });
    else if (accepted === null) toast(t('invite.expired'));
  });
}

/* ======================================================================
   Salle d'attente + duel temps réel
   ====================================================================== */

function fmtFromSettings(s) {
  if (s.type === 'timed') return FORMATS.timed(60);
  if (s.type === 'sudden') return FORMATS.sudden(s.n || 10);
  return FORMATS.race(s.n || 10);
}

function sanitizeSettings(s) {
  const ops = Array.isArray(s?.ops) ? s.ops.filter((o) => ['add', 'sub', 'mul', 'div'].includes(o)) : [];
  return {
    ops: ops.length ? ops : ['add'],
    level: [1, 2, 3, 4].includes(+s?.level) ? +s.level : 2,
    type: ['race', 'timed', 'sudden'].includes(s?.type) ? s.type : 'race',
    n: [5, 10, 20].includes(+s?.n) ? +s.n : 10,
  };
}

function sanitizeProfile(p) {
  return {
    id: typeof p?.id === 'string' ? p.id.slice(0, 40) : null,
    name: String(p?.name || '?').slice(0, 16),
    avatar: String(p?.avatar || '🙂').slice(0, 4),
    elo: Number.isFinite(+p?.elo) ? +p.elo : 1000,
    level: Number.isFinite(+p?.level) ? +p.level : 1,
  };
}

let activeLobby = null;

export async function openLobby({ role, code, inviteTo = null }) {
  if (activeLobby) activeLobby.close();
  const L = {
    role,
    code: code || randomCode(),
    settings: sanitizeSettings(data.lastRoom),
    me: { ready: false, ranked: true },
    opp: null, // { profile, ready, ranked }
    link: null,
    room: null,
    status: 'connecting', // connecting | waiting | ready | error | closed
    error: '',
    inGame: false,
    inviteTo,
    inviteExpires: 0,
    offs: [],
    closed: false,
  };
  activeLobby = L;

  L.close = () => {
    if (L.closed) return;
    L.closed = true;
    try { L.link?.send({ type: 'leave' }); } catch { /* */ }
    L.offs.forEach((f) => f());
    setTimeout(() => { try { L.room?.close(); } catch { /* */ } }, 200);
    if (L.inviteTo && !L.opp) api.cancelInvite(L.inviteTo.id).catch(() => {});
    if (activeLobby === L) activeLobby = null;
  };

  go('lobby', L);
  try {
    if (role === 'host') {
      for (let i = 0; i < 3; i++) {
        try { L.room = await hostRoom(L.code); break; } catch (e) {
          if (e && e.type === 'unavailable-id') L.code = randomCode(); else throw e;
        }
      }
      if (!L.room) throw new Error('room');
      L.status = 'waiting';
      L.room.onGuest = (link) => attach(L, link);
      if (inviteTo) {
        const r = await api.sendInvite(inviteTo.id, L.code, L.settings);
        L.inviteExpires = r.expires;
        setTimeout(() => { if (!L.opp && !L.closed) { L.inviteExpired = true; redraw(L); } }, r.expires - Date.now());
      }
    } else {
      L.room = await joinRoom(L.code);
      attach(L, L.room.link);
      L.link.send({ type: 'hello', profile: myPublic(), ranked: L.me.ranked });
      L.status = 'waiting';
    }
  } catch (e) {
    L.status = 'error';
    L.error = role === 'guest' ? t('lobby.notFound') : t('lobby.netError');
    if (e && e.code) L.error = t('error.' + e.code, {}, L.error);
  }
  redraw(L);
}

function attach(L, link) {
  L.link = link;
  const on = (type, fn) => L.offs.push(link.on(type, fn));
  on('hello', (m) => {
    const fresh = !L.opp;
    L.opp = { profile: sanitizeProfile(m.profile), ready: false, ranked: !!m.ranked };
    if (L.role === 'host' && fresh) {
      link.send({ type: 'hello', profile: myPublic(), ranked: L.me.ranked });
      link.send({ type: 'settings', settings: L.settings });
      fx.notify();
    }
    redraw(L);
  });
  on('settings', (m) => { if (L.role === 'guest') { L.settings = sanitizeSettings(m.settings); L.me.ready = false; redraw(L); } });
  on('ready', (m) => { if (L.opp) { L.opp.ready = !!m.ready; redraw(L); maybeStart(L); } });
  on('ranked', (m) => { if (L.opp) { L.opp.ranked = !!m.ranked; redraw(L); } });
  on('start', (m) => { if (L.role === 'guest') launch(L, m.seed >>> 0, sanitizeSettings(m.settings), !!m.ranked); });
  on('full', () => { L.status = 'error'; L.error = t('lobby.full'); redraw(L); });
  on('leave', () => { if (!L.inGame) { toast(t('lobby.oppLeft')); L.opp = null; L.status = 'error'; L.error = t('lobby.oppLeft'); redraw(L); } });
  on('lost', () => {
    if (L.inGame) return;
    if (L.role === 'host') { L.opp = null; L.link = null; L.me.ready = false; L.status = 'waiting'; redraw(L); }
    else { L.status = 'error'; L.error = t('lobby.connLost'); redraw(L); }
  });
}

function maybeStart(L) {
  if (L.role !== 'host' || !L.opp || !L.me.ready || !L.opp.ready || L.inGame) return;
  const seed = randomSeed();
  const ranked = L.me.ranked && L.opp.ranked;
  L.link.send({ type: 'start', seed, settings: L.settings, ranked });
  launch(L, seed, L.settings, ranked);
}

async function launch(L, seed, settings, ranked) {
  if (L.inGame) return;
  L.inGame = true;
  L.me.ready = false;
  if (L.opp) L.opp.ready = false;
  const fmt = fmtFromSettings(settings);
  const series = createSeries({ seed, ops: settings.ops, level: settings.level });
  const o = L.opp.profile;
  const result = await runGame({
    mode: 'friend', title: `${opsLabel(settings.ops)} · ${t('setup.levelN', { n: settings.level })}`,
    series, format: fmt, link: L.link, antiCheat: true,
    opponent: { kind: 'remote', name: o.name, avatar: o.avatar, id: o.id, elo: o.elo },
  }, {
    // Le classement exige l'accord des deux joueurs et un match d'au moins 15 s.
    prepare: (r) => {
      r.ranked = ranked && r.durationMs >= 15000;
      if (ranked && !r.ranked) r.unrankedReason = t('results.tooShort');
    },
    rematch: () => { L.inGame = false; L.me.ready = true; L.link?.send({ type: 'ready', ready: true }); go('lobby', L); maybeStart(L); },
    onBack: () => { L.close(); go('friends'); },
  });
  L.inGame = false;
  return result;
}

register('lobby', (L) => {
  redraw(L, true);
});

function redraw(L, force = false) {
  if (!force && currentScreen() !== 'lobby') return;
  if (activeLobby !== L) return;
  const host = L.role === 'host';
  const s = L.settings;
  const opp = L.opp;
  const link = `${location.origin}${location.pathname}#salon=${L.code}`;
  const playerCard = (p, ready, ranked, mine) => `
    <div class="lobby-player ${mine ? 'me' : 'opp'} ${ready ? 'ready' : ''}">
      ${avatarBadge(p.avatar, 'xl')}
      <b>${esc(p.name)}</b>
      <small>Elo ${Math.round(p.elo)}</small>
      <span class="ready-tag">${ready ? '✅ ' + esc(t('lobby.isReady')) : esc(t('lobby.notReady'))}</span>
      ${ranked ? `<span class="ranked-tag">🏆 ${esc(t('lobby.wantsRanked'))}</span>` : ''}
    </div>`;
  const settingsBlock = `
    <div class="card">
      <h2 class="card-title">${esc(t('lobby.settings'))} ${host ? '' : `<small class="muted">${esc(t('lobby.hostDecides'))}</small>`}</h2>
      ${opsChips(s.ops, { disabled: !host })}
      <div class="spacer"></div>
      ${levelSeg(s.level, [1, 2, 3, 4], { disabled: !host })}
      <div class="spacer"></div>
      ${segmented('type', [
        { value: 'race', label: t('format.race') },
        { value: 'timed', label: t('format.timed') },
        { value: 'sudden', label: t('format.sudden') },
      ], s.type, { disabled: !host, label: t('setup.format') })}
      ${s.type !== 'timed' ? `<div class="spacer"></div>${segmented('n', [5, 10, 20].map((n) => ({ value: n, label: t('format.nCorrect', { n }) })), s.n, { disabled: !host, label: t('format.target') })}` : ''}
      <p class="hint">${esc(t('format.help.' + s.type, { n: s.n }))}</p>
    </div>`;

  let body;
  if (L.status === 'connecting') {
    body = `<div class="center-block"><div class="spinner"></div><p>${esc(t('lobby.connecting'))}</p></div>`;
  } else if (L.status === 'error') {
    body = `<div class="center-block"><div class="big-emoji">😕</div><p>${esc(L.error)}</p>
      <button class="btn primary" data-act="leave">${esc(t('results.back'))}</button></div>`;
  } else {
    body = `
      ${host ? `<div class="card room-code">
        <small>${esc(t('lobby.code'))}</small>
        <div class="code big">${esc(L.code)}</div>
        <div class="row">
          <button class="btn small ghost" data-act="copy">📋 ${esc(t('lobby.copyCode'))}</button>
          <button class="btn small gold" data-act="share">📤 ${esc(t('lobby.shareLink'))}</button>
        </div>
        ${L.inviteTo && !opp ? `<p class="muted small">${esc(L.inviteExpired ? t('lobby.inviteExpired', { name: L.inviteTo.pseudo }) : t('lobby.invited', { name: L.inviteTo.pseudo }))}</p>` : ''}
      </div>` : ''}
      <div class="lobby-vs">
        ${playerCard(myPublic(), L.me.ready, L.me.ranked, true)}
        <span class="vs">VS</span>
        ${opp ? playerCard(opp.profile, opp.ready, opp.ranked, false) : `<div class="lobby-player empty"><div class="spinner"></div><small>${esc(t('lobby.waitingGuest'))}</small></div>`}
      </div>
      ${settingsBlock}
      <label class="switch-row card"><span>🏆 ${esc(t('lobby.ranked'))}<small class="muted block">${esc(t('lobby.rankedHelp'))}</small></span>
        <input type="checkbox" class="switch" data-change="ranked" ${L.me.ranked ? 'checked' : ''}></label>
      <div class="actions sticky-actions">
        <button class="btn ${L.me.ready ? 'ghost' : 'primary'} big" data-act="ready" ${opp ? '' : 'disabled'}>${esc(L.me.ready ? t('lobby.cancelReady') : t('lobby.ready'))}</button>
      </div>`;
  }
  render(`
    <section class="screen lobby">
      ${topBar(t('lobby.title'), { right: '' })}
      ${body}
    </section>`, {
    back: () => leave(),
    leave: () => leave(),
    copy: async () => { try { await navigator.clipboard.writeText(L.code); toast(t('lobby.codeCopied')); } catch { toast(L.code); } },
    share: () => shareLink(link, t('lobby.shareText', { name: displayName(), code: L.code })),
    ops: () => hostSettingsChanged(L),
    level: () => hostSettingsChanged(L),
    type: () => hostSettingsChanged(L, true),
    n: () => hostSettingsChanged(L),
    ranked: (el) => { L.me.ranked = el.checked; L.link?.send({ type: 'ranked', ranked: L.me.ranked }); },
    ready: () => {
      L.me.ready = !L.me.ready;
      L.link?.send({ type: 'ready', ready: L.me.ready });
      redraw(L);
      maybeStart(L);
    },
  }, null, { keepScroll: !force });

  async function leave() {
    if (L.opp && L.status !== 'error' && !(await confirmModal(t('lobby.leaveTitle'), t('lobby.leaveBody'), t('lobby.leave')))) return;
    L.close();
    go('friends');
  }
}

function hostSettingsChanged(L, redrawAll = false) {
  if (L.role !== 'host') return;
  const root = document.getElementById('app');
  const ops = readOps(root);
  if (!ops.length) { toast(t('setup.pickOp')); redraw(L); return; }
  L.settings = sanitizeSettings({ ops, level: readRadio(root, 'level'), type: readRadio(root, 'type'), n: readRadio(root, 'n') || L.settings.n });
  data.lastRoom = { ...L.settings };
  save();
  // Tout changement de règle annule les « Prêt ».
  L.me.ready = false;
  if (L.opp) L.opp.ready = false;
  L.link?.send({ type: 'settings', settings: L.settings });
  L.link?.send({ type: 'ready', ready: false });
  if (redrawAll) redraw(L);
  else {
    const btn = document.querySelector('[data-act="ready"]');
    if (btn) { btn.textContent = t('lobby.ready'); btn.className = 'btn primary big'; }
    const hint = document.querySelector('.lobby .hint');
    if (hint) hint.textContent = t('format.help.' + L.settings.type, { n: L.settings.n });
  }
}

export { replace, back };

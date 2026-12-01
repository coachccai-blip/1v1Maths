// Écrans : connexion, accueil, entraînement, bots, test de niveau, défi du jour,
// révision, résultats, statistiques, profil, défis asynchrones.
import {
  data, save, displayName, avatar, playerLevel, currentStreak, weakPoints, opSummary, speedHistory,
  commitResult, isBotUnlocked, dateKey, forgiveError, AVATARS, BADGE_IDS, socialAllowed, resetAll,
} from './store.js';
import { createSeries, createReviewSeries, createPlacementSeries, randomSeed, dailySeed, OPS, SYMBOL, LEVELS } from './questions.js';
import { BOTS, MIRROR, getBot, createBotOpponent, createGhostOpponent } from './bots.js';
import { playGame, FORMATS } from './game.js';
import { render, esc, toast, modal, confirmModal, fx, fmtPct, fmtSec, sparkline, shareLink, $, mathHtml } from './ui.js';
import { t } from './i18n.js';
import { register, go, back, replace, setBackGuard } from './router.js';
import { opsChips, levelSeg, segmented, readOps, readRadio, opsLabel, formatLabel, avatarBadge, topBar, wdl } from './components.js';
import * as api from './api.js';

const me = () => ({ name: displayName(), avatar: avatar() });

/* ======================================================================
   Lancement d'une partie (écran « game ») + résultats
   ====================================================================== */

register('game', (cfg) => {
  setBackGuard(() => document.querySelector('.game [data-act="quit"]')?.click());
  return playGame(cfg).finally(() => setBackGuard(null));
});

/** Joue une partie puis affiche les résultats. `ctx` : rejouer, infos du bot… */
export async function runGame(cfg, ctx = {}) {
  const result = await go('game', { me: me(), ...cfg });
  if (result.aborted) { back(); return result; }
  Object.assign(result, ctx.extra || {});
  if (ctx.prepare) ctx.prepare(result);
  const news = ctx.noCommit ? null : commitResult(result);
  if (ctx.after) ctx.after(result, news);
  replace('results', result, news, ctx);
  return result;
}

register('results', (result, news, ctx = {}) => {
  const r = result;
  const solo = !r.opp;
  const title = solo
    ? (r.mode === 'placement' ? t('results.placementDone') : t('results.finished'))
    : r.outcome === 'win' ? t('results.win') : r.outcome === 'loss' ? t('results.loss') : t('results.draw');
  const cls = solo ? 'solo' : r.outcome;
  if (!solo) (r.outcome === 'win' ? fx.win : r.outcome === 'loss' ? fx.lose : fx.good)();
  else fx.win();

  const reasonText = r.reason === 'forfeit' ? t('results.byForfeit') : r.reason === 'abandon' ? t('results.abandon') : '';
  const statCol = (who, s, label) => `
    <div class="res-player ${who}">
      <div class="res-head">${avatarBadge(s.avatar || avatar())}<span>${esc(label)}</span></div>
      <div class="res-score">${s.correct}</div>
      <dl class="res-stats">
        <div><dt>${esc(t('results.precision'))}</dt><dd>${fmtPct(s.precision)}</dd></div>
        <div><dt>${esc(t('results.avgTime'))}</dt><dd>${fmtSec(s.avgMs)}</dd></div>
      </dl>
    </div>`;

  const mistakes = r.me.mistakes || [];
  const newsHtml = news ? [
    news.xp ? `<span class="pill gold">+${news.xp} XP</span>` : '',
    news.eloDelta != null ? `<span class="pill ${news.eloDelta >= 0 ? 'good' : 'bad'}">Elo ${news.eloDelta >= 0 ? '+' : ''}${Math.round(news.eloDelta)}</span>` : '',
    news.unlocked ? `<span class="pill blue">🔓 ${esc(t('results.unlocked', { name: getBot(news.unlocked).name }))}</span>` : '',
    ...(news.badges || []).map((b) => `<span class="pill gold">🏅 ${esc(t('badge.' + b))}</span>`),
  ].join('') : '';

  const extraBlock = ctx.resultExtra ? ctx.resultExtra(r) : '';

  render(`
    <section class="screen results ${cls}">
      <div class="res-banner">
        <div class="res-burst" aria-hidden="true"></div>
        <h1>${esc(title)}</h1>
        ${reasonText ? `<p class="muted">${esc(reasonText)}</p>` : ''}
        ${solo ? `<p class="res-sub">${esc(t('results.soloLine', { c: r.me.correct, a: r.me.attempts, time: fmtSec(r.durationMs) }))}</p>` : ''}
        ${r.ranked === false && r.mode === 'friend' && r.unrankedReason ? `<p class="muted small">${esc(r.unrankedReason)}</p>` : ''}
        ${r.suspicious ? `<p class="warn small">⚠️ ${esc(t('results.suspicious'))}</p>` : ''}
      </div>
      ${newsHtml ? `<div class="pills center">${newsHtml}</div>` : ''}
      ${extraBlock}
      <div class="res-grid ${solo ? 'single' : ''}">
        ${statCol('me', { ...r.me, avatar: avatar() }, displayName())}
        ${solo ? '' : statCol('opp', r.opp, r.opp.name)}
      </div>
      <div class="card">
        <h2 class="card-title">${esc(t('results.mistakes'))}</h2>
        ${mistakes.length ? `<ul class="mistakes">${mistakes.map((m) => `
          <li><span class="m-q">${mathHtml(m.text)}</span><span class="m-given">${esc(m.given)}</span><span class="m-ok">= ${esc(m.answer)}</span></li>`).join('')}</ul>`
          : `<p class="muted">${esc(t('results.noMistakes'))}</p>`}
      </div>
      <div class="actions sticky-actions">
        ${ctx.rematch ? `<button class="btn primary big" data-act="rematch">${esc(ctx.rematchLabel || t('results.rematch'))}</button>` : ''}
        <button class="btn ghost big" data-act="done">${esc(t('results.back'))}</button>
      </div>
    </section>`, {
    rematch: () => ctx.rematch(),
    done: () => (ctx.onBack ? ctx.onBack() : go(ctx.backTo || 'home')),
    ...(ctx.resultActs || {}),
  });
});

/* ======================================================================
   Connexion / création de compte
   ====================================================================== */

register('auth', (mode = 'signup', notice = '') => {
  let avatarSel = AVATARS[Math.floor(Math.random() * AVATARS.length)];
  const acts = {
    tab: (b) => { mode = b.dataset.mode; view(); },
    pick: (b) => {
      avatarSel = b.dataset.a;
      document.querySelectorAll('.avatar-pick').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
    },
    minor: (el) => $('#consent-row').classList.toggle('hidden', !el.checked),
  };
  const html = () => `
    <section class="screen auth">
      <div class="auth-hero">
        <img src="img/logo.webp" alt="${esc(t('app.name'))}" class="auth-logo" width="320" height="320">
        <p class="tagline">${esc(t('auth.tagline'))}</p>
      </div>
      ${notice ? `<p class="notice">${esc(notice)}</p>` : ''}
      <div class="seg auth-tabs" role="tablist">
        <button role="tab" class="seg-btn ${mode === 'signup' ? 'on' : ''}" aria-selected="${mode === 'signup'}" data-act="tab" data-mode="signup">${esc(t('auth.signup'))}</button>
        <button role="tab" class="seg-btn ${mode === 'login' ? 'on' : ''}" aria-selected="${mode === 'login'}" data-act="tab" data-mode="login">${esc(t('auth.login'))}</button>
      </div>
      ${mode === 'signup' ? `
      <form class="card form" id="auth-form" novalidate>
        <label class="field"><span>${esc(t('auth.pseudo'))}</span>
          <input class="input" name="pseudo" autocomplete="username" minlength="3" maxlength="16" required placeholder="${esc(t('auth.pseudoPh'))}"></label>
        <label class="field"><span>${esc(t('auth.email'))} <small class="muted">${esc(t('common.optional'))}</small></span>
          <input class="input" name="email" type="email" autocomplete="email" placeholder="prenom@exemple.fr"></label>
        <label class="field"><span>${esc(t('auth.password'))}</span>
          <input class="input" name="password" type="password" autocomplete="new-password" minlength="6" required placeholder="${esc(t('auth.passwordPh'))}"></label>
        <fieldset class="field"><legend>${esc(t('auth.avatar'))}</legend>
          <div class="avatar-grid">${AVATARS.map((a) => `<button type="button" class="avatar-pick ${a === avatarSel ? 'on' : ''}" data-act="pick" data-a="${a}" aria-label="${esc(t('auth.avatar'))} ${a}" aria-pressed="${a === avatarSel}">${a}</button>`).join('')}</div>
        </fieldset>
        <label class="check"><input type="checkbox" name="minor" data-change="minor"> <span>${esc(t('auth.minor'))}</span></label>
        <label class="check consent hidden" id="consent-row"><input type="checkbox" name="consent"> <span>${esc(t('auth.consent'))}</span></label>
        <p class="form-error" id="form-error" role="alert"></p>
        <button class="btn primary big" type="submit">${esc(t('auth.create'))}</button>
        <p class="muted small center">${esc(t('auth.privacy'))}</p>
      </form>` : `
      <form class="card form" id="auth-form" novalidate>
        <label class="field"><span>${esc(t('auth.loginId'))}</span>
          <input class="input" name="login" autocomplete="username" required></label>
        <label class="field"><span>${esc(t('auth.password'))}</span>
          <input class="input" name="password" type="password" autocomplete="current-password" required></label>
        <p class="form-error" id="form-error" role="alert"></p>
        <button class="btn primary big" type="submit">${esc(t('auth.loginBtn'))}</button>
      </form>`}
    </section>`;
  const view = () => { render(html(), acts); bind(); };

  const bind = () => {
    const form = $('#auth-form');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = new FormData(form);
      const errEl = $('#form-error');
      const btn = form.querySelector('[type=submit]');
      errEl.textContent = '';
      btn.disabled = true;
      btn.classList.add('loading');
      try {
        if (mode === 'signup') {
          await api.signup({
            pseudo: String(f.get('pseudo') || '').trim(),
            email: String(f.get('email') || '').trim(),
            password: String(f.get('password') || ''),
            avatar: avatarSel,
            minor: !!f.get('minor'),
            consent: !!f.get('consent'),
          });
          window.dispatchEvent(new Event('app:login'));
          go('placement-intro');
        } else {
          await api.login(String(f.get('login') || '').trim(), String(f.get('password') || ''));
          window.dispatchEvent(new Event('app:login'));
          go('home');
        }
      } catch (err) {
        errEl.textContent = t('error.' + (err.code || 'server'), {}, t('error.server'));
        btn.disabled = false;
        btn.classList.remove('loading');
      }
    });
  };
  view();
});

/* ======================================================================
   Accueil
   ====================================================================== */

register('home', () => {
  const lv = playerLevel();
  const streak = currentStreak();
  const today = dateKey();
  const daily = data.dailyChallenge[today];
  const weak = weakPoints(5);
  const invites = api.social.invites.length;
  render(`
    <section class="screen home">
      <header class="home-head">
        <button class="me-chip" data-act="profile" aria-label="${esc(t('nav.profile'))}">
          ${avatarBadge(avatar(), 'lg')}
          <span class="me-info">
            <b>${esc(displayName())}</b>
            <span class="lvl"><span>${esc(t('home.level', { n: lv.level }))}</span><span class="xpbar"><span style="width:${Math.round(lv.progress * 100)}%"></span></span></span>
          </span>
        </button>
        <div class="streak ${streak ? 'on' : ''}" title="${esc(t('home.streakTitle'))}" aria-label="${esc(t('home.streakAria', { n: streak }))}">🔥<b>${streak}</b></div>
      </header>

      <img src="img/logo.webp" alt="" class="home-logo" width="160" height="160">

      ${invites ? `<button class="banner invite" data-act="friends">⚔️ ${esc(t('home.pendingInvites', { n: invites }))}</button>` : ''}

      <div class="modes">
        <button class="mode-card training" data-act="training">
          <span class="mode-icon" aria-hidden="true">🎯</span>
          <span class="mode-text"><b>${esc(t('home.training'))}</b><small>${esc(t('home.trainingSub'))}</small></span>
          <span class="chev" aria-hidden="true">›</span>
        </button>
        <button class="mode-card bots" data-act="bots">
          <span class="mode-icon" aria-hidden="true">🤖</span>
          <span class="mode-text"><b>${esc(t('home.bots'))}</b><small>${esc(t('home.botsSub', { n: data.botsBeaten.length }))}</small></span>
          <span class="chev" aria-hidden="true">›</span>
        </button>
        <button class="mode-card friends" data-act="friends">
          <span class="mode-icon" aria-hidden="true">⚔️</span>
          <span class="mode-text"><b>${esc(t('home.friends'))}</b><small>${esc(t('home.friendsSub', { n: api.social.friends.filter((f) => f.online).length }))}</small></span>
          <span class="chev" aria-hidden="true">›</span>
        </button>
      </div>

      <button class="daily-card ${daily ? 'done' : ''}" data-act="daily">
        <span class="daily-cal" aria-hidden="true"><small>${new Date().toLocaleDateString('fr-FR', { month: 'short' })}</small><b>${new Date().getDate()}</b></span>
        <span class="mode-text"><b>${esc(t('home.daily'))}</b>
          <small>${daily ? esc(t('home.dailyDone', { c: daily.correct, time: fmtSec(daily.ms) })) : esc(t('home.dailySub'))}</small></span>
        <span class="chev" aria-hidden="true">›</span>
      </button>

      ${weak.length ? `
      <button class="review-card" data-act="review">
        <span class="mode-icon small" aria-hidden="true">🧠</span>
        <span class="mode-text"><b>${esc(t('home.review'))}</b><small>${weak.slice(0, 3).map((w) => mathHtml(w.text)).join(' · ')}</small></span>
        <span class="chev" aria-hidden="true">›</span>
      </button>` : ''}
      ${data.pendingSync ? `<p class="muted small center">☁️ ${esc(t('home.pendingSync'))}</p>` : ''}
    </section>`, {
    training: () => go('training'),
    bots: () => go('bots'),
    friends: () => go('friends'),
    daily: () => startDaily(),
    review: () => go('review'),
    profile: () => go('profile'),
  });
});

/* ======================================================================
   Entraînement
   ====================================================================== */

register('training', () => {
  const s = data.lastTraining;
  render(`
    <section class="screen">
      ${topBar(t('training.title'))}
      <div class="card">
        <h2 class="card-title">${esc(t('setup.ops'))}</h2>
        ${opsChips(s.ops)}
        <p class="hint" id="mix-hint">${esc(s.ops.length > 1 ? t('setup.mixedHint') : '')}</p>
      </div>
      <div class="card">
        <h2 class="card-title">${esc(t('setup.level'))}</h2>
        ${levelSeg(s.level)}
        <p class="hint" id="level-ex">${esc(levelExample(s.ops, s.level))}</p>
      </div>
      <div class="card">
        <h2 class="card-title">${esc(t('setup.format'))}</h2>
        ${segmented('format', [
          { value: 'q10', label: t('format.q10') },
          { value: 'q20', label: t('format.q20') },
          { value: 't60', label: t('format.t60') },
        ], s.format, { label: t('setup.format') })}
      </div>
      <div class="actions sticky-actions">
        <button class="btn primary big" data-act="play">${esc(t('common.play'))}</button>
      </div>
    </section>`, {
    back: () => back(),
    ops: () => refresh(),
    level: () => refresh(),
    format: () => refresh(),
    play: () => {
      const root = document.getElementById('app');
      const ops = readOps(root);
      if (!ops.length) { toast(t('setup.pickOp')); return; }
      const level = +readRadio(root, 'level');
      const format = readRadio(root, 'format');
      data.lastTraining = { ops, level, format };
      save();
      startTraining(ops, level, format);
    },
  });
  function refresh() {
    const root = document.getElementById('app');
    const ops = readOps(root);
    const level = +readRadio(root, 'level');
    $('#mix-hint').textContent = ops.length > 1 ? t('setup.mixedHint') : '';
    $('#level-ex').textContent = levelExample(ops.length ? ops : ['add'], level);
  }
});

function levelExample(ops, level) {
  const ex = { add: ['7 + 5', '47 + 8', '38 + 47', '268 + 357'], sub: ['14 − 6', '52 − 7', '81 − 36', '503 − 278'], mul: ['4 × 3', '7 × 8', '23 × 4', '17 × 14'], div: ['20 ÷ 4', '56 ÷ 7', '84 ÷ 6', '312 ÷ 12'] };
  return t('setup.example') + ' ' + ops.map((o) => ex[o][level - 1]).join(' · ');
}

function startTraining(ops, level, format) {
  const fmt = format === 't60' ? FORMATS.timed(60) : FORMATS.count(format === 'q20' ? 20 : 10);
  const series = createSeries({ seed: randomSeed(), ops, level });
  runGame({ mode: 'training', title: `${opsLabel(ops)} · ${t('setup.levelN', { n: level })}`, series, format: fmt, correction: true }, {
    rematch: () => startTraining(ops, level, format),
    rematchLabel: t('results.again'),
    backTo: 'home',
  });
}

/* ======================================================================
   Bots
   ====================================================================== */

register('bots', () => {
  const card = (b, i, unlocked) => {
    const rec = data.bots[b.id];
    const beaten = data.botsBeaten.includes(b.id);
    return `
      <li>
        <button class="bot-card ${unlocked ? '' : 'locked'} ${beaten ? 'beaten' : ''}" data-act="${unlocked ? 'bot' : 'locked'}" data-id="${b.id}" ${unlocked ? '' : 'aria-disabled="true"'}>
          <span class="bot-emoji" aria-hidden="true">${unlocked ? b.emoji : '🔒'}</span>
          <span class="bot-info">
            <b>${esc(b.name)} <small>${esc(t(b.tagKey))}</small></b>
            <small>${esc(t('bots.levels', { l: b.levels.join('–') }))} · ${esc(t('bots.speed', { s: (b.t[0] / 1000).toFixed(1).replace('.', ','), e: (b.t[1] / 1000).toFixed(1).replace('.', ',') }))}</small>
            ${unlocked ? `<small class="rec">${esc(wdl(rec))}${beaten ? ' · ✅' : ''}</small>` : `<small class="rec">${esc(i > 0 ? t('bots.unlockBy', { name: BOTS[i - 1].name }) : '')}</small>`}
          </span>
          <span class="chev" aria-hidden="true">${unlocked ? '›' : ''}</span>
        </button>
      </li>`;
  };
  const mirrorUnlocked = data.botsBeaten.includes('pip');
  render(`
    <section class="screen">
      ${topBar(t('bots.title'))}
      <p class="lead">${esc(t('bots.lead'))}</p>
      <ol class="bot-list career">
        ${BOTS.map((b, i) => card(b, i, isBotUnlocked(i))).join('')}
      </ol>
      <h2 class="section-title">${esc(t('bots.adaptive'))}</h2>
      <ul class="bot-list">
        <li>
          <button class="bot-card mirror ${mirrorUnlocked ? '' : 'locked'}" data-act="${mirrorUnlocked ? 'bot' : 'locked'}" data-id="miroir">
            <span class="bot-emoji" aria-hidden="true">${mirrorUnlocked ? MIRROR.emoji : '🔒'}</span>
            <span class="bot-info"><b>${esc(MIRROR.name)} <small>${esc(t(MIRROR.tagKey))}</small></b>
              <small>${esc(mirrorUnlocked ? t('bots.mirrorSub') : t('bots.unlockBy', { name: 'Pip' }))}</small>
              ${mirrorUnlocked ? `<small class="rec">${esc(wdl(data.bots.miroir))}</small>` : ''}</span>
            <span class="chev" aria-hidden="true">${mirrorUnlocked ? '›' : ''}</span>
          </button>
        </li>
      </ul>
    </section>`, {
    back: () => back(),
    bot: (b) => go('bot-setup', b.dataset.id),
    locked: () => toast(t('bots.lockedToast')),
  });
});

register('bot-setup', (botId) => {
  const bot = getBot(botId);
  const last = data.lastBot[botId] || { ops: data.lastTraining.ops, level: bot.levels[bot.levels.length - 1] };
  const level = bot.levels.includes(last.level) ? last.level : bot.levels[bot.levels.length - 1];
  render(`
    <section class="screen">
      ${topBar(bot.name)}
      <div class="bot-hero">
        <span class="bot-emoji xl" aria-hidden="true">${bot.emoji}</span>
        <p>${esc(t('bots.intro.' + bot.id))}</p>
        <p class="muted small">${esc(t('bots.rules'))}</p>
      </div>
      <div class="card">
        <h2 class="card-title">${esc(t('setup.ops'))}</h2>
        ${opsChips(last.ops)}
      </div>
      <div class="card">
        <h2 class="card-title">${esc(t('setup.level'))}</h2>
        ${levelSeg(level, bot.levels)}
      </div>
      <div class="actions sticky-actions">
        <button class="btn gold big" data-act="play">${esc(t('bots.fight', { name: bot.name }))}</button>
      </div>
    </section>`, {
    back: () => back(),
    play: () => {
      const root = document.getElementById('app');
      const ops = readOps(root);
      if (!ops.length) { toast(t('setup.pickOp')); return; }
      const lv = +readRadio(root, 'level');
      data.lastBot[botId] = { ops, level: lv };
      save();
      startBotMatch(bot, ops, lv);
    },
  });
});

function startBotMatch(bot, ops, level) {
  const fmt = FORMATS.race(10);
  const series = createSeries({ seed: randomSeed(), ops, level });
  const factor = bot.id === 'miroir' ? data.mirror.factor : 1;
  const opponent = createBotOpponent(bot, series, fmt, { factor });
  runGame({ mode: 'bot', title: `${opsLabel(ops)} · ${t('setup.levelN', { n: level })}`, series, format: fmt, opponent, antiCheat: false }, {
    extra: { botId: bot.id },
    after: () => {
      if (bot.id === 'miroir') {
        import('./bots.js').then(({ nextMirrorFactor }) => {
          data.mirror.factor = nextMirrorFactor(data.mirror.factor, data.mirror.history);
          save();
        });
      }
    },
    rematch: () => startBotMatch(bot, ops, level),
    backTo: 'bots',
    onBack: () => go('bots'),
  });
}

/* ======================================================================
   Test de positionnement (premier lancement)
   ====================================================================== */

register('placement-intro', () => {
  render(`
    <section class="screen center-screen">
      <div class="big-emoji" aria-hidden="true">⏱️</div>
      <h1>${esc(t('placement.title'))}</h1>
      <p class="lead">${esc(t('placement.lead'))}</p>
      <div class="actions">
        <button class="btn primary big" data-act="start">${esc(t('placement.start'))}</button>
        <button class="btn ghost" data-act="skip">${esc(t('placement.skip'))}</button>
      </div>
    </section>`, {
    start: () => startPlacement(),
    skip: () => go('home'),
  });
});

register('placement', () => startPlacement());

function startPlacement() {
  const series = createPlacementSeries();
  runGame({
    mode: 'placement', title: t('placement.title'), series, format: FORMATS.timed(30),
    correction: true, onAnswer: (q, ok, ms) => series.feedback(ok, ms, q),
  }, {
    after: (result) => {
      const st = series.state;
      const speed = result.me.correct;
      const level = Math.max(1, Math.min(4, st.maxLevel - (st.level < st.maxLevel ? 1 : 0)));
      let botIdx = Math.min(4, Math.max(0, level - 1 + (speed >= 12 ? 1 : 0) - (speed < 5 ? 1 : 0)));
      if (level === 1) botIdx = Math.min(botIdx, 1);
      data.placement = { level, botIdx, at: Date.now() };
      data.lastTraining.level = level;
      save();
      result.placement = { level, botIdx };
    },
    resultExtra: (r) => `
      <div class="card reco">
        <h2 class="card-title">${esc(t('placement.reco'))}</h2>
        <p>${esc(t('placement.recoLevel', { n: r.placement.level, label: t('level.' + r.placement.level) }))}</p>
        <p>${esc(t('placement.recoBot', { name: BOTS[r.placement.botIdx].name }))} ${BOTS[r.placement.botIdx].emoji}</p>
      </div>`,
    rematch: () => go('bot-setup', BOTS[data.placement.botIdx].id),
    rematchLabel: t('placement.fightReco'),
    backTo: 'home',
  });
}

/* ======================================================================
   Défi du jour et révision des erreurs
   ====================================================================== */

function startDaily() {
  const key = dateKey();
  const already = !!data.dailyChallenge[key];
  const series = createSeries({ seed: dailySeed(key), ops: OPS, level: 2 });
  runGame({ mode: 'daily', title: t('home.daily'), series, format: FORMATS.count(20), correction: true }, {
    extra: { dateKey: key },
    resultExtra: () => {
      const official = data.dailyChallenge[key];
      const friends = api.social.friends.filter((f) => f.daily && f.daily.date === key);
      const rows = [
        { name: displayName(), avatar: avatar(), ...official, me: true },
        ...friends.map((f) => ({ name: f.pseudo, avatar: f.avatar, correct: f.daily.correct, ms: f.daily.ms })),
      ].sort((a, b) => b.correct - a.correct || a.ms - b.ms);
      return `<div class="card">
        <h2 class="card-title">${esc(t('daily.board'))}</h2>
        ${already ? `<p class="muted small">${esc(t('daily.replayNote'))}</p>` : ''}
        <ol class="board">${rows.map((r, i) => `<li class="${r.me ? 'me' : ''}"><span class="rank">${i + 1}</span>${avatarBadge(r.avatar)}<span class="b-name">${esc(r.name)}</span><span class="b-val">${r.correct}/20 · ${fmtSec(r.ms)}</span></li>`).join('')}</ol>
        ${friends.length ? '' : `<p class="muted small">${esc(t('daily.noFriends'))}</p>`}
      </div>`;
    },
    backTo: 'home',
  });
}

register('review', () => {
  const weak = weakPoints(20);
  if (!weak.length) { toast(t('review.none')); go('home'); return; }
  render(`
    <section class="screen">
      ${topBar(t('review.title'))}
      <p class="lead">${esc(t('review.lead'))}</p>
      <div class="card"><ul class="weak-list">${weak.map((w) => `<li><span>${mathHtml(w.text)}</span><span class="muted">${esc(t('review.missed', { n: w.n }))}</span></li>`).join('')}</ul></div>
      <div class="actions sticky-actions">
        <button class="btn primary big" data-act="go">${esc(t('review.start'))}</button>
      </div>
    </section>`, {
    back: () => back(),
    go: () => startReview(),
  });
});

function startReview() {
  const items = weakPoints(20);
  const series = createReviewSeries(items);
  runGame({
    mode: 'review', title: t('review.title'), series, format: FORMATS.count(Math.min(20, Math.max(10, items.length))),
    correction: true, onAnswer: (q, ok) => { if (ok) forgiveError(q); },
  }, { rematch: () => (weakPoints(1).length ? startReview() : go('home')), rematchLabel: t('results.again'), backTo: 'home' });
}

/* ======================================================================
   Défi asynchrone (lien de partage, 24 h)
   ====================================================================== */

const b64 = {
  enc: (obj) => btoa(unescape(encodeURIComponent(JSON.stringify(obj)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
  dec: (s) => JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/'))))),
};

export function startAsyncCreate() {
  const ops = data.lastRoom.ops;
  const level = data.lastRoom.level;
  const seed = randomSeed();
  const fmt = FORMATS.race(10);
  const series = createSeries({ seed, ops, level });
  let challenge = null;
  runGame({ mode: 'async', title: t('async.title'), series, format: fmt, recordEvents: true, antiCheat: true }, {
    after: (r) => {
      challenge = {
        v: 1, seed, ops, level, format: fmt, name: displayName(), avatar: avatar(), id: data.profile?.id,
        events: r.events, reachedAt: r.me.reachedAt, correct: r.me.correct, attempts: r.me.attempts,
        exp: Date.now() + 24 * 3600 * 1000,
      };
    },
    resultExtra: (r) => `<div class="card center"><p>${esc(t('async.share', { c: r.me.correct, time: fmtSec(r.durationMs) }))}</p>
      <button class="btn gold" data-act="share">📤 ${esc(t('async.shareBtn'))}</button></div>`,
    resultActs: {
      share: () => {
        if (challenge) shareLink(`${location.origin}${location.pathname}#defi=${b64.enc(challenge)}`, t('async.shareText', { name: displayName() }));
      },
    },
    backTo: 'friends',
  });
}

export function openAsyncChallenge(code) {
  let ch;
  try { ch = b64.dec(code); } catch { toast(t('async.invalid')); go('home'); return; }
  if (!ch || ch.v !== 1 || !Array.isArray(ch.events)) { toast(t('async.invalid')); go('home'); return; }
  if (ch.exp < Date.now()) { toast(t('async.expired')); go('home'); return; }
  const left = ch.exp - Date.now();
  render(`
    <section class="screen center-screen">
      <div class="vs-hero">${avatarBadge(ch.avatar, 'xl')}<span class="vs">VS</span>${avatarBadge(avatar(), 'xl')}</div>
      <h1>${esc(t('async.received', { name: ch.name }))}</h1>
      <p class="lead">${esc(t('async.receivedLead', { ops: opsLabel(ch.ops), level: ch.level }))}</p>
      <p class="muted">${esc(t('async.timeLeft', { h: Math.floor(left / 3600000), m: Math.floor((left % 3600000) / 60000) }))}</p>
      <div class="actions">
        <button class="btn gold big" data-act="go">${esc(t('async.accept'))}</button>
        <button class="btn ghost" data-act="home">${esc(t('results.back'))}</button>
      </div>
    </section>`, {
    go: () => {
      const series = createSeries({ seed: ch.seed, ops: ch.ops, level: ch.level });
      const ghost = createGhostOpponent(ch);
      runGame({ mode: 'async', title: t('async.title'), series, format: ch.format, opponent: ghost, antiCheat: true }, { backTo: 'home' });
    },
    home: () => go('home'),
  });
}

/* ======================================================================
   Statistiques
   ====================================================================== */

register('stats', () => {
  const weak = weakPoints(5);
  const opCard = (op) => {
    const s = opSummary(op);
    const hist = speedHistory(op).map((x) => x.avg);
    return `
      <div class="card op-card op-${op}">
        <div class="op-head"><span class="op-sym opsym" aria-hidden="true">${SYMBOL[op]}</span><h3>${esc(t('op.' + op))}</h3></div>
        <div class="kpis">
          <div><b>${fmtPct(s.precision)}</b><small>${esc(t('stats.precision'))}</small></div>
          <div><b>${fmtSec(s.avg)}</b><small>${esc(t('stats.speed'))}</small></div>
          <div><b>${s.ok}</b><small>${esc(t('stats.correct'))}</small></div>
        </div>
        <div class="levels-row">${LEVELS.map((l) => {
          const b = s.byLevel[l];
          return `<div class="lv-cell ${b ? '' : 'empty'}"><small>${esc(t('setup.levelShort', { n: l }))}</small><b>${b ? fmtPct(b.precision) : '—'}</b></div>`;
        }).join('')}</div>
        <div class="spark-row"><small class="muted">${esc(t('stats.trend'))}</small>${sparkline(hist)}</div>
      </div>`;
  };
  const h2h = Object.entries(data.h2h || {});
  render(`
    <section class="screen">
      ${topBar(t('stats.title'), { back: false })}
      <div class="card duel-summary">
        <div><small>${esc(t('stats.vsBots'))}</small><b>${esc(wdl(data.duels.bot))}</b></div>
        <div><small>${esc(t('stats.vsFriends'))}</small><b>${esc(wdl(data.duels.friend))}</b></div>
      </div>
      ${OPS.map(opCard).join('')}
      <div class="card">
        <h2 class="card-title">${esc(t('stats.weak'))}</h2>
        ${weak.length ? `<ul class="weak-list">${weak.map((w) => `<li><span>${mathHtml(w.text)} = ${esc(w.answer)}</span><span class="muted">${esc(t('review.missed', { n: w.n }))}</span></li>`).join('')}</ul>
          <button class="btn primary" data-act="review">🧠 ${esc(t('home.review'))}</button>` : `<p class="muted">${esc(t('stats.noWeak'))}</p>`}
      </div>
      ${h2h.length ? `<div class="card"><h2 class="card-title">${esc(t('stats.h2h'))}</h2>
        <ul class="h2h">${h2h.map(([, r]) => `<li><span>${esc(r.name)}</span><b>${r.w} – ${r.l}</b></li>`).join('')}</ul></div>` : ''}
    </section>`, {
    review: () => go('review'),
  });
});

/* ======================================================================
   Profil & réglages
   ====================================================================== */

const BADGE_ICONS = { first: '🎉', add100: '➕', sub100: '➖', mul100: '✖️', div100: '➗', duel10: '🏆', zero: '🤖', streak7: '🔥', friendWin: '🤝', daily: '📅', perfect: '💯', flash: '⚡' };

register('profile', () => {
  const lv = playerLevel();
  const p = data.profile || {};
  const st = data.settings;
  const toggle = (key) => `
    <label class="switch-row"><span>${esc(t('settings.' + key))}</span>
      <input type="checkbox" class="switch" data-change="setting" data-key="${key}" ${st[key] ? 'checked' : ''}></label>`;
  render(`
    <section class="screen">
      ${topBar(t('profile.title'), { back: false })}
      <div class="card profile-card">
        <button class="avatar-btn" data-act="avatar" aria-label="${esc(t('profile.changeAvatar'))}">${avatarBadge(avatar(), 'xl')}<span class="edit-dot">✎</span></button>
        <div class="profile-main">
          <h2>${esc(displayName())}</h2>
          <p class="muted small">${esc(t('profile.friendCode'))} <b class="code">${esc(p.friendCode || '—')}</b></p>
          <div class="lvl big"><span>${esc(t('home.level', { n: lv.level }))}</span><span class="xpbar"><span style="width:${Math.round(lv.progress * 100)}%"></span></span><small>${lv.rest}/${lv.need} XP</small></div>
        </div>
      </div>
      <div class="card kpis three">
        <div><b>${Math.round(data.elo)}</b><small>Elo</small></div>
        <div><b>${data.botsBeaten.length}/5</b><small>${esc(t('profile.botsBeaten'))}</small></div>
        <div><b>${data.streak.best}</b><small>${esc(t('profile.bestStreak'))}</small></div>
      </div>
      <div class="card">
        <h2 class="card-title">${esc(t('profile.career'))}</h2>
        <div class="career-row">${BOTS.map((b) => `<span class="career-step ${data.botsBeaten.includes(b.id) ? 'on' : ''}" title="${esc(b.name)}">${b.emoji}<small>${esc(b.name)}</small></span>`).join('<span class="career-line"></span>')}</div>
      </div>
      <div class="card">
        <h2 class="card-title">${esc(t('profile.badges'))}</h2>
        <div class="badges">${BADGE_IDS.map((id) => `<div class="badge ${data.badges[id] ? 'on' : ''}"><span aria-hidden="true">${BADGE_ICONS[id]}</span><small>${esc(t('badge.' + id))}</small></div>`).join('')}</div>
      </div>
      <div class="card">
        <h2 class="card-title">${esc(t('settings.title'))}</h2>
        ${toggle('autoValidate')}${toggle('sound')}${toggle('vibration')}${toggle('colorblind')}${toggle('contrast')}
      </div>
      ${p.minor ? `<div class="card"><h2 class="card-title">${esc(t('profile.parental'))}</h2>
        <label class="switch-row"><span>${esc(t('auth.consent'))}</span><input type="checkbox" class="switch" data-change="consent" ${p.consent ? 'checked' : ''}></label>
        <p class="muted small">${esc(t('profile.parentalNote'))}</p></div>` : ''}
      <div class="card list-actions">
        <button class="row-btn" data-act="placement">⏱️ ${esc(t('profile.redoPlacement'))}</button>
        <button class="row-btn" data-act="password">🔑 ${esc(t('profile.changePassword'))}</button>
        <button class="row-btn" data-act="logout">🚪 ${esc(t('profile.logout'))}</button>
        <button class="row-btn danger" data-act="delete">🗑️ ${esc(t('profile.delete'))}</button>
      </div>
      <p class="muted small center">${esc(t('app.name'))} · v1.0</p>
    </section>`, {
    setting: (el) => {
      data.settings[el.dataset.key] = el.checked;
      save();
      applySettings();
    },
    consent: async (el) => {
      try { await api.updateProfile({ consent: el.checked }); toast(t('common.saved')); } catch (e) { el.checked = !el.checked; toast(t('error.' + e.code, {}, t('error.server'))); }
    },
    avatar: async () => {
      const chosen = await modal({
        title: t('profile.changeAvatar'),
        body: `<div class="avatar-grid">${AVATARS.map((a) => `<button type="button" class="avatar-pick ${a === avatar() ? 'on' : ''}" data-a="${a}">${a}</button>`).join('')}</div>`,
        actions: [{ label: t('common.cancel'), value: null }],
        onMount: (m, close) => m.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b) close(b.dataset.a); }),
      });
      if (!chosen) return;
      try { await api.updateProfile({ avatar: chosen }); go('profile'); } catch (e) { toast(t('error.' + e.code, {}, t('error.server'))); }
    },
    placement: () => go('placement-intro'),
    password: () => changePassword(),
    logout: async () => {
      if (!(await confirmModal(t('profile.logout'), t('profile.logoutConfirm'), t('profile.logout')))) return;
      await api.logout();
      window.dispatchEvent(new Event('app:logout'));
    },
    delete: () => deleteAccount(),
  });
});

async function changePassword() {
  const v = { old: '', neu: '' };
  const res = await modal({
    title: t('profile.changePassword'),
    body: `<label class="field"><span>${esc(t('profile.oldPassword'))}</span><input class="input" type="password" id="pw-old" autocomplete="current-password"></label>
           <label class="field"><span>${esc(t('profile.newPassword'))}</span><input class="input" type="password" id="pw-new" autocomplete="new-password" minlength="6"></label>`,
    actions: [{ label: t('common.cancel'), value: null }, { label: t('common.save'), value: 'ok', primary: true }],
    onMount: (m, close) => {
      m.querySelector('#pw-old').addEventListener('input', (e) => { v.old = e.target.value; });
      m.querySelector('#pw-new').addEventListener('input', (e) => { v.neu = e.target.value; });
      m.querySelector('#pw-new').addEventListener('keydown', (e) => { if (e.key === 'Enter') close('ok'); });
    },
  });
  if (res !== 'ok') return;
  try {
    await api.updateProfile({ oldPassword: v.old, password: v.neu });
    toast(t('profile.passwordChanged'));
  } catch (e) {
    toast(t('error.' + e.code, {}, t('error.server')));
  }
}

async function deleteAccount() {
  let pw = '';
  const ok = await modal({
    title: t('profile.delete'),
    body: `<p>${esc(t('profile.deleteBody'))}</p><label class="field"><span>${esc(t('auth.password'))}</span><input class="input" type="password" id="del-pw"></label>`,
    actions: [{ label: t('common.cancel'), value: false }, { label: t('profile.deleteOk'), value: true, danger: true }],
    onMount: (m) => m.querySelector('#del-pw').addEventListener('input', (e) => { pw = e.target.value; }),
  });
  if (!ok) return;
  try {
    await api.deleteAccount(pw);
    toast(t('profile.deleted'));
    window.dispatchEvent(new Event('app:logout'));
  } catch (e) {
    toast(t('error.' + e.code, {}, t('error.server')));
  }
}

export function applySettings() {
  document.body.classList.toggle('colorblind', !!data.settings.colorblind);
  document.body.classList.toggle('contrast', !!data.settings.contrast);
}

export { socialAllowed, resetAll };

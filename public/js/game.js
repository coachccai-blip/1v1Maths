// Moteur de partie commun à tous les modes (entraînement, bots, amis, défi du jour…)
// et écran de jeu : question en grand, pavé numérique, chrono, barres de progression.
import { data, recordAnswer, save } from './store.js';
import { render, esc, fx, fmtClock, confirmModal, mathHtml } from './ui.js';
import { t } from './i18n.js';
import { PENALTY_MS } from './bots.js';
import { decide } from './decide.js';

export { decide };

export const MIN_ANSWER_MS = 300; // anti-triche : réponse « impossible » en dessous
const CORRECTION_MS = 1300;

export const FORMATS = {
  race: (n = 10) => ({ type: 'race', n, limit: 90 }),
  timed: (s = 60) => ({ type: 'timed', limit: s }),
  sudden: (n = 10) => ({ type: 'sudden', n, limit: 90 }),
  count: (n = 10) => ({ type: 'count', n, limit: null }),
};

const pickNum = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
function sanitizeState(m) {
  return {
    idx: pickNum(m.idx) ?? 0,
    correct: pickNum(m.correct) ?? 0,
    attempts: pickNum(m.attempts) ?? 0,
    reachedAt: pickNum(m.reachedAt),
    eliminatedAt: pickNum(m.eliminatedAt),
    endAt: pickNum(m.endAt),
    avgMs: pickNum(m.avgMs),
    suspicious: pickNum(m.suspicious) ?? 0,
  };
}

function progressRatio(fmt, s, other) {
  if (fmt.type === 'race' || fmt.type === 'sudden') return Math.min(1, s.correct / fmt.n);
  if (fmt.type === 'count') return Math.min(1, s.idx / fmt.n);
  return Math.min(1, s.correct / Math.max(20, s.correct, other ? other.correct : 0));
}

/**
 * Lance une partie et renvoie une promesse résolue avec le résultat.
 * cfg : { mode, title, series, format, correction, opponent, link, me:{name,avatar},
 *         antiCheat, record, onAnswer, recordEvents }
 */
export function playGame(cfg) {
  return new Promise((resolve) => {
    const fmt = cfg.format;
    const series = cfg.series;
    const opp = cfg.opponent || null; // bot / fantôme (update) ou distant (link)
    const link = cfg.link || null;
    const oppState = opp ? (opp.state || { idx: 0, correct: 0, attempts: 0, reachedAt: null, eliminatedAt: null }) : null;
    const me = { idx: 0, correct: 0, attempts: 0, reachedAt: null, eliminatedAt: null, endAt: null, done: false, mistakes: [], okTimes: [], events: [], suspicious: 0 };
    const missed = new Map();

    let input = '';
    let q = null;
    let shownAt = 0;
    let blockedUntil = 0;
    let t0 = 0;
    let started = false;
    let ended = false;
    let tickTimer = null;
    let oppFinal = null;
    let forfeit = null; // 'me' | 'opp'
    let waitTimer = null;
    const offs = [];

    const now = () => performance.now();
    const elapsed = () => (started ? now() - t0 : 0);
    const limitMs = fmt.limit ? fmt.limit * 1000 : null;

    const oppBar = opp ? `
      <div class="pbar opp">
        <span class="pbar-avatar" aria-hidden="true">${esc(opp.avatar)}</span>
        <div class="pbar-main">
          <div class="pbar-name">${esc(opp.name)}</div>
          <div class="track"><div class="fill" id="fill-opp"></div></div>
        </div>
        <b class="pbar-score" id="score-opp">0</b>
      </div>` : '';

    const root = render(`
      <section class="game ${opp ? 'versus' : 'solo'}" aria-label="${esc(t('game.aria'))}">
        <div class="game-top">
          <button class="icon-btn" data-act="quit" aria-label="${esc(t('game.quit'))}">✕</button>
          <div class="game-title">${esc(cfg.title || '')}</div>
          <div class="clock" id="clock" role="timer" aria-live="off">${limitMs ? fmtClock(limitMs) : '0:00'}</div>
        </div>
        <div class="bars">
          <div class="pbar me">
            <span class="pbar-avatar" aria-hidden="true">${esc(cfg.me?.avatar || '🙂')}</span>
            <div class="pbar-main">
              <div class="pbar-name">${esc(cfg.me?.name || t('game.you'))}</div>
              <div class="track"><div class="fill" id="fill-me"></div></div>
            </div>
            <b class="pbar-score" id="score-me">0</b>
          </div>
          ${oppBar}
        </div>
        <div class="stage" id="stage">
          <div class="q-index" id="q-index"></div>
          <div class="question" id="question" aria-live="polite"></div>
          <div class="answer" id="answer"><span id="answer-text"></span><span class="caret" aria-hidden="true"></span></div>
          <div class="feedback" id="feedback" aria-live="assertive"></div>
        </div>
        <div class="keypad" id="keypad" role="group" aria-label="${esc(t('game.keypad'))}">
          ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button class="key" data-key="${n}">${n}</button>`).join('')}
          <button class="key key-del" data-key="del" aria-label="${esc(t('game.erase'))}">⌫</button>
          <button class="key" data-key="0">0</button>
          <button class="key key-ok ${data.settings.autoValidate ? 'auto' : ''}" data-key="ok" aria-label="${esc(t('game.validate'))}">✓</button>
        </div>
        <div class="overlay countdown" id="countdown" aria-live="assertive"></div>
        <div class="overlay waiting hidden" id="waiting"><div class="spinner"></div><p>${esc(t('game.waitingOpp'))}</p></div>
      </section>`, { quit: () => quit() }, () => teardown());

    const el = {
      question: root.querySelector('#question'),
      answer: root.querySelector('#answer-text'),
      answerBox: root.querySelector('#answer'),
      feedback: root.querySelector('#feedback'),
      stage: root.querySelector('#stage'),
      clock: root.querySelector('#clock'),
      fillMe: root.querySelector('#fill-me'),
      scoreMe: root.querySelector('#score-me'),
      fillOpp: root.querySelector('#fill-opp'),
      scoreOpp: root.querySelector('#score-opp'),
      keypad: root.querySelector('#keypad'),
      countdown: root.querySelector('#countdown'),
      waiting: root.querySelector('#waiting'),
      qIndex: root.querySelector('#q-index'),
    };

    /* ----- Affichage ----- */

    function showQuestion() {
      q = series.at(me.idx);
      el.question.innerHTML = mathHtml(q.text);
      el.question.setAttribute('aria-label', q.text.replace('÷', 'divisé par').replace('×', 'fois').replace('−', 'moins').replace('+', 'plus'));
      el.question.classList.remove('pop');
      void el.question.offsetWidth;
      el.question.classList.add('pop');
      el.qIndex.textContent = fmt.type === 'count' ? t('game.qOf', { i: me.idx + 1, n: fmt.n }) : '';
      input = '';
      shownAt = now();
      renderAnswer();
    }

    function renderAnswer() {
      el.answer.textContent = input;
      el.answerBox.classList.toggle('empty', !input);
    }

    function flash(kind) {
      el.stage.classList.remove('good', 'bad');
      void el.stage.offsetWidth;
      el.stage.classList.add(kind);
    }

    function updateHud() {
      const e = elapsed();
      el.clock.textContent = limitMs ? fmtClock(limitMs - e) : fmtClock(e);
      el.clock.classList.toggle('hurry', !!limitMs && limitMs - e < 10000 && started);
      el.fillMe.style.width = `${progressRatio(fmt, me, oppState) * 100}%`;
      el.scoreMe.textContent = fmt.type === 'count' ? `${me.correct}/${fmt.n}` : me.correct;
      if (oppState) {
        el.fillOpp.style.width = `${progressRatio(fmt, oppState, me) * 100}%`;
        el.scoreOpp.textContent = oppState.correct;
      }
    }

    /* ----- Saisie ----- */

    function press(key) {
      if (!started || me.done) return;
      if (now() < blockedUntil) return;
      if (key === 'del') { input = input.slice(0, -1); renderAnswer(); return; }
      if (key === 'ok') { submit(); return; }
      if (input.length >= 6) return;
      input = (input === '0' ? '' : input) + key;
      renderAnswer();
      if (data.settings.autoValidate && input.length === String(q.answer).length) submit();
    }

    const onKeypad = (e) => {
      const b = e.target.closest('[data-key]');
      if (!b) return;
      e.preventDefault();
      press(b.dataset.key);
      b.classList.remove('hit');
      void b.offsetWidth;
      b.classList.add('hit');
    };
    el.keypad.addEventListener('click', onKeypad);

    const onKey = (e) => {
      if (document.querySelector('.modal-backdrop')) return;
      if (/^[0-9]$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('del');
      else if (e.key === 'Enter') press('ok');
      else if (e.key === 'Escape') quit();
      else return;
      e.preventDefault();
    };
    document.addEventListener('keydown', onKey);

    function submit() {
      if (!input || me.done) return;
      const ms = now() - shownAt;
      const value = parseInt(input, 10);
      const ok = value === q.answer;
      if (ok && cfg.antiCheat && ms < MIN_ANSWER_MS) {
        // Réponse impossible : ignorée et signalée.
        me.suspicious++;
        input = '';
        renderAnswer();
        return;
      }
      me.attempts++;
      me.events.push([Math.round(elapsed()), ok ? 1 : 0]);
      if (cfg.record !== false) recordAnswer(q, ok, ms);
      if (cfg.onAnswer) cfg.onAnswer(q, ok, ms);

      if (ok) {
        me.correct++;
        me.okTimes.push(ms);
        fx.good();
        flash('good');
        el.feedback.textContent = '';
        me.idx++;
        if ((fmt.type === 'race' || fmt.type === 'sudden') && me.correct >= fmt.n) {
          me.reachedAt = elapsed();
          finishLocal();
        } else if (fmt.type === 'count' && me.idx >= fmt.n) {
          finishLocal();
        } else {
          showQuestion();
        }
      } else {
        fx.bad();
        flash('bad');
        if (!missed.has(q.key)) missed.set(q.key, { text: q.text, answer: q.answer, given: value });
        if (fmt.type === 'sudden') {
          me.eliminatedAt = elapsed();
          el.feedback.innerHTML = `<span class="bad-text">${esc(t('game.eliminated'))}</span>`;
          finishLocal();
        } else if (cfg.correction) {
          // Entraînement : correction immédiate puis question suivante.
          el.feedback.innerHTML = `<span class="bad-text">✗ ${mathHtml(q.text)} = <b>${q.answer}</b></span>`;
          blockedUntil = now() + CORRECTION_MS;
          el.keypad.classList.add('blocked');
          me.idx++;
          setTimeout(() => {
            if (me.done) return;
            el.keypad.classList.remove('blocked');
            el.feedback.textContent = '';
            if (fmt.type === 'count' && me.idx >= fmt.n) finishLocal();
            else showQuestion();
          }, CORRECTION_MS);
        } else {
          // Duel : la question reste, 1 s de blocage.
          blockedUntil = now() + PENALTY_MS;
          input = '';
          renderAnswer();
          el.keypad.classList.add('blocked');
          el.feedback.innerHTML = `<span class="bad-text">${esc(t('game.penalty'))}</span>`;
          setTimeout(() => {
            if (me.done) return;
            el.keypad.classList.remove('blocked');
            el.feedback.textContent = '';
          }, PENALTY_MS);
        }
      }
      sendProgress();
      updateHud();
    }

    /* ----- Réseau (duel entre amis) ----- */

    function publicState() {
      const avg = me.okTimes.length ? me.okTimes.reduce((s, x) => s + x, 0) / me.okTimes.length : null;
      return { idx: me.idx, correct: me.correct, attempts: me.attempts, reachedAt: me.reachedAt, eliminatedAt: me.eliminatedAt, endAt: me.endAt, avgMs: avg, suspicious: me.suspicious };
    }
    function sendProgress() {
      if (link) link.send({ type: 'prog', state: publicState() });
    }
    if (link) {
      offs.push(link.on('prog', (m) => { if (m.state) Object.assign(oppState, sanitizeState(m.state)); }));
      offs.push(link.on('final', (m) => {
        oppFinal = sanitizeState(m.state || {});
        Object.assign(oppState, oppFinal);
        if (!me.done) finishLocal(); else endGame();
      }));
      offs.push(link.on('quit', () => { forfeit = 'opp'; if (!me.done) finishLocal(); endGame(); }));
      offs.push(link.on('lost', () => { if (!ended) { forfeit = 'opp'; if (!me.done) finishLocal(); endGame(); } }));
    }

    /* ----- Boucle ----- */

    function tick() {
      const e = elapsed();
      if (opp && opp.update && !me.done) opp.update(e);
      if (!me.done) {
        const oppDecisive = oppState && fmt.type !== 'timed' && (oppState.reachedAt != null || oppState.eliminatedAt != null);
        if (limitMs && e >= limitMs) finishLocal();
        else if (oppDecisive && !link) finishLocal();
        else if (oppDecisive && link) finishLocal();
      }
      updateHud();
    }

    function finishLocal() {
      if (me.done) return;
      me.done = true;
      me.endAt = Math.min(elapsed(), limitMs ?? Infinity);
      el.keypad.classList.add('blocked');
      if (opp && opp.update) { opp.update(me.endAt); opp.stop(); }
      if (link) {
        link.send({ type: 'final', state: publicState() });
        if (oppFinal || forfeit) endGame();
        else {
          el.waiting.classList.remove('hidden');
          // Si l'adversaire ne répond plus, forfait au bout de 10 s.
          waitTimer = setTimeout(() => { if (!ended) { forfeit = 'opp'; endGame(); } }, 10000);
        }
      } else {
        setTimeout(endGame, 350);
      }
    }

    function summary(s, times) {
      const avg = times && times.length ? times.reduce((a, x) => a + x, 0) / times.length : s.avgMs ?? (s.correct ? (s.endAt ?? elapsed()) / s.correct : null);
      return {
        correct: s.correct, attempts: s.attempts,
        precision: s.attempts ? s.correct / s.attempts : null,
        avgMs: avg, reachedAt: s.reachedAt, eliminatedAt: s.eliminatedAt,
      };
    }

    function endGame() {
      if (ended) return;
      ended = true;
      teardown();
      let outcome = null;
      let reason = null;
      if (opp) {
        if (forfeit === 'opp') { outcome = 'win'; reason = 'forfeit'; }
        else if (forfeit === 'me') { outcome = 'loss'; reason = 'abandon'; }
        else {
          const d = decide(fmt, me, oppState);
          outcome = d > 0 ? 'win' : d < 0 ? 'loss' : 'draw';
          reason = me.reachedAt != null || oppState.reachedAt != null ? 'reach' : me.eliminatedAt != null || oppState.eliminatedAt != null ? 'eliminated' : 'time';
        }
      }
      const oppSummary = opp ? { ...summary(oppState), name: opp.name, avatar: opp.avatar, id: opp.id, elo: opp.elo } : null;
      // Signalement des scores anormaux (adversaire distant trop rapide).
      const suspicious = !!(link && oppState && ((oppState.suspicious || 0) > 2 || (oppState.correct >= 5 && oppState.avgMs != null && oppState.avgMs < 450)));
      save();
      resolve({
        mode: cfg.mode,
        format: fmt,
        outcome,
        reason,
        me: { ...summary(me, me.okTimes), mistakes: [...missed.values()] },
        opp: oppSummary,
        durationMs: me.endAt ?? elapsed(),
        events: cfg.recordEvents ? me.events : undefined,
        suspicious,
      });
    }

    function teardown() {
      clearInterval(tickTimer);
      clearTimeout(waitTimer);
      el.keypad.removeEventListener('click', onKeypad);
      document.removeEventListener('keydown', onKey);
      offs.forEach((f) => f());
      offs.length = 0;
    }

    async function quit() {
      if (ended) return;
      const ok = await confirmModal(t('game.quitTitle'), link ? t('game.quitFriend') : t('game.quitBody'), t('game.quitOk'), true);
      if (!ok || ended) return;
      if (link) {
        link.send({ type: 'quit' });
        forfeit = 'me';
        me.done = true;
        me.endAt = elapsed();
        endGame();
      } else {
        ended = true;
        teardown();
        save();
        resolve({ mode: cfg.mode, aborted: true });
      }
    }

    /* ----- Compte à rebours puis départ ----- */

    let n = 3;
    const step = () => {
      if (ended) return;
      if (n > 0) {
        el.countdown.innerHTML = `<span class="cd-num">${n}</span>`;
        fx.tick();
        n--;
        setTimeout(step, 1000);
      } else {
        el.countdown.innerHTML = `<span class="cd-num go">${esc(t('game.go'))}</span>`;
        fx.go();
        setTimeout(() => el.countdown.classList.add('hidden'), 450);
        started = true;
        t0 = now();
        showQuestion();
        sendProgress();
        tickTimer = setInterval(tick, 100);
      }
    };
    step();
    updateHud();
  });
}

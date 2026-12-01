// Composants d'interface réutilisés par plusieurs écrans.
import { OPS, SYMBOL, LEVELS } from './questions.js';
import { esc } from './ui.js';
import { t } from './i18n.js';

/** Puces des opérations (cases à cocher stylées). */
export function opsChips(selected, { name = 'ops', disabled = false } = {}) {
  return `<div class="chips ops-chips" role="group" aria-label="${esc(t('setup.ops'))}">
    ${OPS.map((op) => `
      <label class="chip op-${op} ${disabled ? 'disabled' : ''}">
        <input type="checkbox" name="${name}" value="${op}" ${selected.includes(op) ? 'checked' : ''} ${disabled ? 'disabled' : ''} data-change="ops">
        <span class="chip-sym opsym" aria-hidden="true">${SYMBOL[op]}</span>
        <span class="chip-label">${esc(t('op.' + op))}</span>
      </label>`).join('')}
  </div>`;
}

/** Contrôle segmenté générique (boutons radio). */
export function segmented(name, options, value, { disabled = false, label = '' } = {}) {
  return `<div class="seg" role="radiogroup" aria-label="${esc(label)}">
    ${options.map((o) => `
      <label class="seg-item ${o.disabled || disabled ? 'disabled' : ''}">
        <input type="radio" name="${name}" value="${esc(o.value)}" ${String(o.value) === String(value) ? 'checked' : ''} ${o.disabled || disabled ? 'disabled' : ''} data-change="${name}">
        <span>${o.html ?? esc(o.label)}</span>
      </label>`).join('')}
  </div>`;
}

export function levelSeg(level, allowed = LEVELS, opts = {}) {
  return segmented('level', LEVELS.map((l) => ({
    value: l,
    html: `<b>${l}</b><small>${esc(t('level.' + l))}</small>`,
    disabled: !allowed.includes(l),
  })), level, { ...opts, label: t('setup.level') });
}

export const readOps = (root, name = 'ops') => [...root.querySelectorAll(`input[name="${name}"]:checked`)].map((i) => i.value);
export const readRadio = (root, name) => root.querySelector(`input[name="${name}"]:checked`)?.value;

export function opsLabel(ops) {
  if (!ops || !ops.length) return '';
  if (ops.length === 1) return t('op.' + ops[0]);
  return `${t('setup.mixed')} ${ops.map((o) => SYMBOL[o]).join(' ')}`;
}

export function formatLabel(fmt) {
  switch (fmt.type) {
    case 'race': return t('format.raceN', { n: fmt.n });
    case 'timed': return t('format.timedS', { s: fmt.limit });
    case 'sudden': return t('format.sudden');
    case 'count': return t('format.countN', { n: fmt.n });
    default: return '';
  }
}

export function avatarBadge(emoji, cls = '') {
  return `<span class="avatar ${cls}" aria-hidden="true">${esc(emoji)}</span>`;
}

export function topBar(title, { back = true, right = '' } = {}) {
  return `<header class="topbar">
    ${back ? `<button class="icon-btn" data-act="back" aria-label="${esc(t('common.back'))}">‹</button>` : '<span class="icon-spacer"></span>'}
    <h1 class="topbar-title">${esc(title)}</h1>
    ${right || '<span class="icon-spacer"></span>'}
  </header>`;
}

export function wdl(r) {
  return t('wdl', { w: r?.w || 0, l: r?.l || 0, d: r?.d || 0 });
}

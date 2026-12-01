// Navigation entre écrans + barre d'onglets + bouton « retour » Android.
const screens = {};
const stack = [];
let current = null;
export const TABS = ['home', 'friends', 'stats', 'profile'];
const NO_TABBAR = new Set(['auth', 'game', 'lobby', 'placement', 'results']);

export const register = (name, fn) => { screens[name] = fn; };
export const currentScreen = () => current?.name;

function updateTabbar(name) {
  const bar = document.getElementById('tabbar');
  if (!bar) return;
  bar.hidden = NO_TABBAR.has(name);
  document.body.classList.toggle('with-tabbar', !bar.hidden);
  bar.querySelectorAll('[data-tab]').forEach((b) => {
    const on = b.dataset.tab === name;
    b.classList.toggle('active', on);
    if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
}

function show(name, args) {
  window.dispatchEvent(new Event('app:screen-leave'));
  current = { name, args };
  updateTabbar(name);
  if (name !== 'home' && history.state?.app !== 'inner') history.pushState({ app: 'inner' }, '');
  return screens[name](...args);
}

/** Affiche un écran ; les onglets remettent la pile à zéro. */
export function go(name, ...args) {
  if (!screens[name]) throw new Error('Écran inconnu : ' + name);
  if (TABS.includes(name)) stack.length = 0;
  else if (current && current.name !== name) stack.push(current);
  return show(name, args);
}

/** Remplace l'écran courant sans l'empiler (ex. jeu → résultats). */
export function replace(name, ...args) {
  return show(name, args);
}

export function back() {
  const prev = stack.pop();
  if (prev && prev.name !== 'game' && prev.name !== 'results') return show(prev.name, prev.args);
  stack.length = 0;
  return show('home', []);
}

let backGuard = null;
/** Un écran peut intercepter le bouton retour (ex. partie en cours). */
export const setBackGuard = (fn) => { backGuard = fn; };

window.addEventListener('popstate', () => {
  if (backGuard) { history.pushState({ app: 'inner' }, ''); backGuard(); return; }
  if (current && current.name !== 'home') {
    back();
    if (current.name !== 'home') history.pushState({ app: 'inner' }, '');
  }
});

import { diaryScreen } from './screens/diary.js';
import { foodsScreen } from './screens/foods.js';
import { goalScreen } from './screens/goal.js';
import { recipesScreen } from './screens/recipes.js';
import { settingsScreen } from './screens/settings.js';
import { h } from './ui.js';

const ROUTES = { '#/': diaryScreen, '#/alimentos': foodsScreen, '#/receitas': recipesScreen, '#/meta': goalScreen, '#/ajustes': settingsScreen };
const main = document.querySelector('main');
let renderId = 0;

async function render({ keepScroll = true } = {}) {
  const route = ROUTES[location.hash] ? location.hash : '#/';
  const id = ++renderId;
  const scroll = window.scrollY;
  let content;
  try {
    content = await ROUTES[route](() => render());
  } catch (error) {
    console.error(error);
    content = [h('p', { class: 'error' }, `Não foi possível abrir esta tela: ${error.message}`)];
  }
  if (id !== renderId) return; // outra navegação aconteceu no meio do caminho
  main.replaceChildren(...content.flat().filter(Boolean));
  window.scrollTo(0, keepScroll ? scroll : 0);
  for (const link of document.querySelectorAll('nav a')) {
    link.toggleAttribute('aria-current', link.getAttribute('href') === route);
  }
}

window.addEventListener('hashchange', () => {
  for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
  render({ keepScroll: false });
});
document.addEventListener('visibilitychange', () => {
  const editing = document.querySelector('dialog[open]') || (location.hash && location.hash !== '#/');
  if (!document.hidden && !editing) render();
});
render();

// Pede ao navegador para não descartar os dados quando faltar espaço.
navigator.storage?.persist?.();
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch((error) => console.warn('Modo offline indisponível', error));
}

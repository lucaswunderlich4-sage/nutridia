import { searchFoods } from '../calc.js';
import { editFood, foodRow, scanLabel } from '../food-ui.js';
import { store } from '../store.js';
import { h } from '../ui.js';

let onlyMine = false;
let query = '';

export async function foodsScreen(refresh) {
  const foods = onlyMine ? await store.customFoods() : await store.allFoods();
  const list = h('div', { class: 'list' });
  const info = h('p', { class: 'list-title' });
  const search = h('input', { type: 'search', class: 'search', placeholder: 'Buscar alimento', 'aria-label': 'Buscar alimento', value: query });

  const render = () => {
    query = search.value;
    const found = searchFoods(foods, query);
    list.replaceChildren(...found.map((food) => foodRow(food, () => editFood(food, refresh))));
    if (!found.length) info.textContent = onlyMine && !query ? 'Você ainda não cadastrou alimentos.' : 'Nada encontrado.';
    else info.textContent = found.length === 60 ? 'Mostrando 60 resultados. Busque para refinar.' : `${found.length} alimento(s)`;
  };
  search.addEventListener('input', render);
  render();

  const tab = (label, mine) =>
    h('button', { class: `chip${onlyMine === mine ? ' active' : ''}`, type: 'button', 'aria-pressed': String(onlyMine === mine), onclick: () => { onlyMine = mine; refresh(); } }, label);

  return [
    h('div', { class: 'title-row' }, h('h2', {}, 'Alimentos')),
    h('button', { class: 'btn', type: 'button', onclick: () => editFood(null, refresh) }, '+ Cadastrar alimento'),
    h('button', { class: 'btn ghost', type: 'button', onclick: () => scanLabel(refresh) }, 'Ler tabela nutricional (foto)'),
    h('div', { class: 'chips' }, tab('Todos', false), tab('Meus alimentos', true)),
    search,
    info,
    list,
    h('p', { class: 'muted small-text' }, 'Toque em um alimento da TACO para criar uma cópia editável.'),
  ];
}

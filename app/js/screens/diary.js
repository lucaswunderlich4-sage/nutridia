import { addDays, dayTotals, fromISO, goalFor, newDay, sumItems, toISO } from '../calc.js';
import { askQuantity, pickFood, quickKcal } from '../food-ui.js';
import { newId, store } from '../store.js';
import { confirmSheet, field, fmt, h, macroLine, sheet } from '../ui.js';

// Refeições abertas na tela (dia + refeição). Some ao fechar o app: ele abre sempre compacto.
const openMeals = new Set();

let selected = toISO(new Date());
let lastToday = selected;

const loadDay = async (date) => (await store.getDay(date)) ?? newDay(date);

/** Relê o dia antes de alterar, para nunca gravar uma cópia desatualizada. */
async function updateDay(date, change) {
  const day = await loadDay(date);
  change(day);
  await store.saveDay(day);
}

const mealOf = (day, id) => day.meals.find((m) => m.id === id);

function dateStrip(go) {
  const weekday = new Intl.DateTimeFormat('pt-BR', { weekday: 'short' });
  const picker = h('input', {
    type: 'date', class: 'date-input', value: selected, 'aria-label': 'Escolher data',
    onchange: (e) => e.target.value && go(e.target.value),
  });
  return h(
    'div',
    {},
    h(
      'div',
      { class: 'days' },
      [-2, -1, 0, 1, 2].map((offset) => {
        const iso = addDays(selected, offset);
        const date = fromISO(iso);
        return h(
          'button',
          { class: `day${offset === 0 ? ' active' : ''}`, type: 'button', onclick: () => go(iso), 'aria-current': offset === 0 ? 'date' : false },
          h('small', {}, weekday.format(date).replace('.', '')),
          h('span', {}, String(date.getDate())),
        );
      }),
    ),
    picker,
  );
}

function dayTitle() {
  const today = toISO(new Date());
  if (selected === today) return 'Hoje';
  if (selected === addDays(today, -1)) return 'Ontem';
  if (selected === addDays(today, 1)) return 'Amanhã';
  return new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'long' }).format(fromISO(selected));
}

function macroBar(label, eaten, target) {
  const ratio = target ? Math.min(100, (eaten / target) * 100) : 0;
  return h(
    'div',
    { class: 'macro' },
    h('span', {}, label),
    h('div', { class: 'bar' }, h('i', { class: target && eaten > target * 1.05 ? 'over' : '', style: `width:${ratio}%` })),
    h('small', {}, h('strong', {}, `${fmt(eaten)}g`), target ? ` / ${fmt(target)}g` : ''),
  );
}

function summary(totals, goal) {
  const rest = goal ? Math.round(goal.kcal) - Math.round(totals.kcal) : 0;
  return h(
    'section',
    { class: 'card' },
    h(
      'div',
      { class: 'summary' },
      h(
        'div',
        {},
        h('h3', {}, 'Meta diária'),
        h('p', { class: 'muted' }, goal ? `${fmt(goal.kcal)} kcal` : 'não definida'),
        h('h3', {}, 'Consumido'),
        h('p', { class: 'muted' }, `${fmt(totals.kcal)} kcal`),
      ),
      goal
        ? h('div', { class: `remaining${rest < 0 ? ' over' : ''}` }, h('strong', {}, fmt(Math.abs(rest))), h('span', {}, rest < 0 ? 'Acima da meta' : 'Restantes'))
        : h('a', { class: 'btn small', href: '#/meta' }, 'Definir meta'),
    ),
    h(
      'div',
      { class: 'grid-3' },
      macroBar('Carboidrato', totals.c, goal?.c),
      macroBar('Proteína', totals.p, goal?.p),
      macroBar('Gordura', totals.f, goal?.f),
    ),
  );
}

function mealCard(meal, date, refresh) {
  const totals = sumItems(meal.items);
  const isExtra = meal.extra === true;
  const key = `${date}|${meal.id}`;

  const removeItem = async (item) => {
    await updateDay(date, (day) => {
      const target = mealOf(day, meal.id);
      target.items = target.items.filter((i) => i.id !== item.id);
    });
    refresh();
  };

  const editQuick = (item) =>
    quickKcal({
      initial: { name: item.name, ...item.per100 },
      onSave: async (data) => {
        await updateDay(date, (day) => {
          const target = mealOf(day, meal.id).items.find((i) => i.id === item.id);
          target.name = data.name;
          target.per100 = { kcal: data.kcal, c: data.c, p: data.p, f: data.f };
        });
        refresh();
      },
      onRemove: () => removeItem(item),
    });

  const editItem = (item) =>
    item.quick ? editQuick(item) : askQuantity({
      title: 'Editar quantidade',
      name: item.name,
      per100: item.per100,
      portion: item.portion,
      grams: item.grams,
      onSave: async (grams) => {
        await updateDay(date, (day) => { mealOf(day, meal.id).items.find((i) => i.id === item.id).grams = grams; });
        refresh();
      },
      onRemove: () => removeItem(item),
    });

  const add = () =>
    pickFood(
      `Adicionar em ${meal.name}`,
      (food, grams) => {
        openMeals.add(key); // ao adicionar, a refeição fica aberta para você ver o que entrou
        return updateDay(date, (day) => {
          // Guarda uma cópia dos valores: editar o alimento depois não muda o histórico.
          mealOf(day, meal.id).items.push({
            id: newId(), foodId: food.id, name: food.name, grams, portion: food.portion, ...(food.quick && { quick: true }),
            per100: { kcal: food.kcal, c: food.c, p: food.p, f: food.f },
          });
        });
      },
      refresh,
    );

  const removeMeal = async () => {
    if (meal.items.length && !(await confirmSheet('Excluir refeição', `Excluir "${meal.name}" e os alimentos lançados nela?`, 'Excluir'))) return;
    await updateDay(date, (day) => { day.meals = day.meals.filter((m) => m.id !== meal.id); });
    refresh();
  };

  const open = openMeals.has(key);
  const bodyId = `meal-${meal.id}`;

  const body = h(
    'div',
    { class: 'meal-body', id: bodyId, hidden: !open },
    meal.items.length
      ? meal.items.map((item) =>
          h(
            'button',
            { class: 'row', type: 'button', onclick: () => editItem(item) },
            h('span', { class: 'row-main' }, h('span', {}, item.name), h('small', {}, item.quick ? macroLine(item.per100) : `${fmt(item.grams, 1)} g`)),
            h('span', { class: 'row-side' }, h('strong', {}, fmt((item.per100.kcal * item.grams) / 100)), h('small', {}, 'kcal')),
          ),
        )
      : h('p', { class: 'muted' }, 'Nenhum alimento nesta refeição.'),
    h('button', { class: 'link', type: 'button', onclick: add }, '+ Adicionar alimento'),
    isExtra && h('button', { class: 'link danger-text', type: 'button', onclick: removeMeal }, 'Excluir refeição'),
  );

  // Abrir e fechar só mostra ou esconde o bloco: sem recarregar a tela e sem pular a rolagem.
  const toggle = h(
    'button',
    {
      class: 'meal-toggle', type: 'button', 'aria-expanded': String(open), 'aria-controls': bodyId,
      onclick: () => {
        const nowOpen = !openMeals.has(key);
        if (nowOpen) openMeals.add(key);
        else openMeals.delete(key);
        toggle.setAttribute('aria-expanded', String(nowOpen));
        body.hidden = !nowOpen;
      },
    },
    h(
      'span',
      { class: 'meal-title' },
      h('h3', {}, meal.name),
      h('small', {}, meal.items.length ? `${meal.items.length} alimento(s)` : 'Nenhum alimento'),
      meal.items.length > 0 && h('small', {}, `C ${fmt(totals.c)} · P ${fmt(totals.p)} · G ${fmt(totals.f)}`),
    ),
    h('span', { class: 'meal-kcal' }, h('strong', {}, fmt(totals.kcal)), h('small', {}, 'kcal')),
    h('span', { class: 'chev', 'aria-hidden': 'true' }, '▾'),
  );

  return h(
    'section',
    { class: 'card meal' },
    h(
      'div',
      { class: 'meal-head' },
      toggle,
      h('button', { class: 'meal-add', type: 'button', 'aria-label': `Adicionar alimento em ${meal.name}`, onclick: add }, '+'),
    ),
    body,
  );
}

function addMealSheet(day, refresh) {
  sheet('Nova refeição', (body, close) => {
    const name = field('Nome', { type: 'text', maxlength: 40, placeholder: 'ex.: Lanche da tarde' });
    const position = h(
      'select',
      {},
      h('option', { value: '' }, 'No começo do dia'),
      day.meals.map((m) => h('option', { value: m.id }, `Depois de ${m.name}`)),
    );
    position.value = day.meals.some((m) => m.id === 'almoco') ? 'almoco' : (day.meals.at(-1)?.id ?? '');
    body.append(
      h(
        'form',
        {
          onsubmit: async (event) => {
            event.preventDefault();
            await updateDay(day.date, (current) => {
              const index = current.meals.findIndex((m) => m.id === position.value);
              current.meals.splice(index + 1, 0, { id: newId(), name: name.input.value.trim() || 'Refeição extra', extra: true, items: [] });
            });
            close();
            refresh();
          },
        },
        name.el,
        h('label', { class: 'field' }, h('span', {}, 'Posição'), position),
        h('button', { class: 'btn', type: 'submit' }, 'Adicionar refeição'),
      ),
    );
  });
}

export async function diaryScreen(refresh) {
  // Se o app ficou aberto de um dia para o outro, acompanha a virada do dia.
  const today = toISO(new Date());
  if (selected === lastToday) selected = today;
  lastToday = today;

  const date = selected;
  const [day, goals] = await Promise.all([loadDay(date), store.goals()]);
  const go = (iso) => { selected = iso; refresh(); };

  return [
    dateStrip(go),
    h('div', { class: 'title-row' }, h('h2', {}, dayTitle()), h('a', { class: 'link', href: '#/meta' }, 'Editar meta')),
    summary(dayTotals(day), goalFor(goals, date)),
    day.meals.map((meal) => mealCard(meal, date, refresh)),
    h('button', { class: 'btn ghost', type: 'button', onclick: () => addMealSheet(day, refresh) }, '+ Adicionar refeição extra'),
  ];
}

export const getSelected = () => selected;
export const setSelected = (date) => { selected = date; };

export async function addItem(date, mealId, item) {
  await updateDay(date, (day) => {
    const meal = mealOf(day, mealId);
    if (!meal) throw new Error('Refeição não encontrada.');
    meal.items.push(item);
  });
}
